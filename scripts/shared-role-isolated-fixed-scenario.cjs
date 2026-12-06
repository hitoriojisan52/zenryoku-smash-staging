'use strict';
// GEN187: fixed fictional scenario. No live entry point or credentials.
// CI runs this through the same private transport against the exact local bundle.
const assert=require('node:assert/strict'),crypto=require('node:crypto');
const {withPrivateTransport,ORIGIN}=require('./shared-role-isolated-private-transport.cjs');
const check=(ok,code)=>{if(!ok)throw Error('ISOLATED_SCENARIO_'+code)};
const hex64=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
async function fixedScenario(call){
 const pin='01020304',master='fictional-master-only';
 const counters={};
 async function request(route,expected,{body,headers,wrongGate}={},read=false){
  const r=await call(route,{body,headers,wrongGate});
  check(r.status===expected,'STATUS');
  counters[expected]=(counters[expected]||0)+1;
  if(!read){await r.body?.cancel();return null;}
  const j=await r.json();
  // Exchange returns {ok:true} and cookies, not a data object. Other
  // successful routes must still have the expected data envelope.
  check(j?.ok===true,'RESPONSE_OK');
  if(route==='auth/liff/exchange'){check(!Object.hasOwn(j,'data'),'EXCHANGE_ENVELOPE');return {r};}
  check(j?.data&&typeof j.data==='object'&&!Array.isArray(j.data),'RESPONSE');
  return {r,data:j.data};
 }
 function cookie(r,name){
  const matches=r.headers.getSetCookie().map(x=>x.split(';')[0]).filter(x=>x.startsWith(name+'='));
  check(matches.length===1&&/^[A-Za-z0-9_-]{32,256}$/.test(matches[0].slice(name.length+1)),'COOKIE');
  return matches[0];
 }
 async function login(role,n){
  const {r,data}=await request('auth/liff/challenge',200,{},true);
  const browser=cookie(r,'__Host-zs_app_browser');
  check(typeof data.challenge==='string'&&data.challenge.length>=32&&data.challenge.length<=256,'CHALLENGE');
  const {r:s}=await request('auth/liff/exchange',200,{body:{challenge:data.challenge,idToken:'iso.'+role+'.'+n.repeat(32),accessToken:'iso-'+role+'-'+n.repeat(32)},headers:{cookie:browser}},true);
  const pair=browser+'; '+cookie(s,'__Host-zs_app_session');
  const {data:j}=await request('auth/session',200,{headers:{cookie:pair}},true);
  check(j.authenticated===true&&j.active===true&&typeof j.csrfToken==='string'&&j.csrfToken.length>=32&&j.csrfToken.length<=256,'SESSION');
  return {cookie:pair,'x-csrf-token':j.csrfToken};
 }
 const status=async h=>(await request('shared-role/status',200,{headers:h},true)).data;
 const begin=async(h,to)=>(await request('shared-role/begin',200,{headers:h,body:{to}},true)).data;
 const confirm=async(h,b,secret,code=200)=>(await request('shared-role/confirm',code,{headers:h,body:{...b,secret}},code===200))?.data;
 await request('auth/liff/challenge',404,{wrongGate:true});
 const owner=await login('owner','a'),member=await login('member','b');
 const s=await status(owner);
 check(s.setupAvailable===true&&s.configured===false&&s.role==='admin','INITIAL_OWNER');
 await request('shared-role/setup',403,{headers:member,body:{pin,confirm:pin,master}});
 check((await request('shared-role/setup',200,{headers:owner,body:{pin,confirm:pin,master}},true)).data.configured===true,'SETUP');
 const b=await begin(member,'developer');
 await confirm(owner,b,pin,409);
 check((await confirm(member,b,pin)).role==='developer','PROMOTE');
 await confirm(member,b,pin,409);
 check((await status(member)).role==='developer','PROMOTE_READBACK');
 // Return to member, then verify the last-admin restriction using the owner.
 check((await confirm(member,await begin(member,'member'),pin)).role==='member','DEMOTE_MEMBER');
 await confirm(owner,await begin(owner,'member'),pin,403);
 check((await status(owner)).role==='admin','LAST_ADMIN');
 // Verify failed attempts are actor-specific and a correct PIN cannot bypass lock.
 for(let i=0;i<5;i++)await confirm(member,await begin(member,'developer'),'01020305',403);
 await confirm(member,await begin(member,'developer'),pin,429);
 check((await status(member)).role==='member','LOCK_READBACK');
 check((await status(owner)).role==='admin','OWNER_READBACK');
 return {counters,checks:['outer_gate','two_fictional_sessions','setup_admin_only','cross_session_denied','replay_denied','promotion','demotion','last_admin_protected','five_denials','lock','role_readback']};
}
async function runFixed({getPlatformProxy,gate,proveTarget}){
 let report;
 const transport=await withPrivateTransport({getPlatformProxy,gate,proveTarget,scenario:async call=>{report=await fixedScenario(call)}});
 check(report?.checks.length===11&&transport.scenarioCompleted===true&&transport.proxyDisposed===true,'COMPLETE');
 return {...transport,...report};
}
// Fixed aggregate-only readback. No credential, session or personal data leaves D1.
const runtimePostimageSql="SELECT (SELECT COUNT(*) FROM members) AS members, (SELECT COUNT(*) FROM members WHERE member_id='M-iso-owner' AND active=1 AND is_admin=1) AS owner, (SELECT COUNT(*) FROM members WHERE member_id='M-iso-member' AND active=1 AND is_admin=0) AS member, (SELECT COUNT(*) FROM app_shared_role_state) AS roles, (SELECT COUNT(*) FROM app_shared_role_state WHERE member_id='M-iso-member' AND role_version=2 AND elevated=0 AND formal_admin=0 AND duty_override=0) AS roleRestored, (SELECT COUNT(*) FROM app_shared_role_config WHERE singleton_key='shared-role' AND pin_version=1) AS config, (SELECT COUNT(*) FROM app_shared_role_config) AS configs, (SELECT COUNT(*) FROM app_developer_accounts) AS legacy, (SELECT COUNT(*) FROM app_shared_role_demotion_witness)+(SELECT COUNT(*) FROM app_shared_role_legacy_witness) AS witnesses, (SELECT COUNT(*) FROM ledger_rows) AS ledgerRows, (SELECT COUNT(*) FROM ledger_rows WHERE row_id='ISO-OPEN' AND ledger_date='2026-12-06' AND income_yen=0 AND expense_yen=0 AND balance_yen=0 AND kind='opening' AND status='confirmed' AND version=1 AND created_by_member_id='M-iso-owner') AS ledgerUnchanged, (SELECT COUNT(*) FROM operation_audit WHERE operation='developer.shared_setup' AND actor_member_id='M-iso-owner') AS setupAudit, (SELECT COUNT(*) FROM operation_audit WHERE operation='developer.shared_role' AND actor_member_id='M-iso-member' AND target_id='M-iso-member') AS roleAudit, (SELECT COUNT(*) FROM operation_audit WHERE operation='developer.shared_denied') AS deniedAudit, (SELECT COUNT(*) FROM operation_audit WHERE operation='developer.shared_denied' AND actor_member_id='M-iso-owner' AND json_extract(result_json,'$.response.reason')='last_admin') AS lastAdminAudit, (SELECT COUNT(*) FROM operation_audit WHERE operation='developer.shared_denied' AND actor_member_id='M-iso-member' AND json_extract(result_json,'$.response.reason')='credential') AS credentialAudit, (SELECT COUNT(*) FROM operation_audit WHERE operation_id IN ('ISO-ADMIN','ISO-OPEN-OP')) AS initialAudit";
const expectedRuntimePostimage=Object.freeze({members:2,owner:1,member:1,roles:1,roleRestored:1,config:1,configs:1,legacy:0,witnesses:0,ledgerRows:1,ledgerUnchanged:1,setupAudit:1,roleAudit:2,deniedAudit:6,lastAdminAudit:1,credentialAudit:5,initialAudit:2});
function verifyRuntimePostimage(row){
 check(row&&Object.keys(row).length===Object.keys(expectedRuntimePostimage).length&&Object.entries(expectedRuntimePostimage).every(([k,v])=>row[k]===v),'POSTIMAGE');
 return true;
}
async function runFixedAndVerify({getPlatformProxy,gate,proveTarget,readPostimage}){
 check(typeof readPostimage==='function','POSTIMAGE_READER');
 const result=await runFixed({getPlatformProxy,gate,proveTarget});
 check(result.calls===34&&result.counters[200]===23&&result.counters[403]===7&&result.counters[404]===1&&result.counters[409]===2&&result.counters[429]===1,'COUNTERS');
 check(await proveTarget()===true,'POST_TARGET');
 const row=await readPostimage(runtimePostimageSql);
 verifyRuntimePostimage(row);
 check(await proveTarget()===true,'POST_TARGET');
 return {...result,postimageVerified:true};
}
module.exports={runFixed,fixedScenario,runFixedAndVerify,runtimePostimageSql,expectedRuntimePostimage,verifyRuntimePostimage};
if(require.main===module){(async()=>{
 const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
 const [artifactPath,runtimeDir]=process.argv.slice(2);
 const artifact=JSON.parse(fs.readFileSync(artifactPath,'utf8'));
 const {Miniflare,convertV4MiniflareOptions}=require(require.resolve('miniflare',{paths:[runtimeDir]}));
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'zs-gen187-local-'));
 const keys=Object.fromEntries(['ISOLATED_GATE_KEY','ISOLATED_AUTH_KEY','ISOLATED_AUDIT_KEY','SHARED_ROLE_SERVICE_KEY','SHARED_CREDENTIAL_PEPPER'].map(k=>[k,crypto.randomBytes(32).toString('hex')]));
 const dummyDb='11111111-1111-4111-8111-111111111111';
 let mf,external=0,disposed=0,phase='BOOT';
 try{
  const opts=convertV4MiniflareOptions({name:'zs-gen187-local',modules:true,script:artifact.bundle.source,compatibilityDate:'2026-11-24',host:'127.0.0.1',port:0,upstream:ORIGIN,cf:false,unsafeRegisterWorker:false,
   bindings:{...keys,ISOLATED_REVISION:artifact.revision,SHARED_CREDENTIAL_SCOPE:'zs-shared-isolated-v1'},d1Databases:{ISOLATED_DB:dummyDb},
   durableObjects:{SHARED_CREDENTIAL_OBJECT:{className:'SharedCredentialObjectCandidate',useSQLite:true}},resourcePersistencePath:path.join(dir,'state'),
   outboundService:async()=>{external++;return new Response(null,{status:503})}});
  assert.equal(opts.enableDevRegistry,false);mf=new Miniflare(opts);await mf.ready;
  phase='INIT';const db=await mf.getD1Database('ISOLATED_DB');
  const ack=await db.batch(artifact.fixture.body.batch.map(x=>db.prepare(x.sql).bind(...x.params)));
  assert.equal(ack.length,artifact.fixture.statements);assert.ok(ack.every(x=>x.success===true));
  phase='SCENARIO';const result=await runFixedAndVerify({readPostimage:sql=>db.prepare(sql).first(),gate:keys.ISOLATED_GATE_KEY,proveTarget:async()=>true,getPlatformProxy:async()=>({env:{ISOLATED_TARGET:{fetch:async(url,init)=>{const res=await mf.dispatchFetch(url,init);console.log('GEN187_LOCAL_HTTP '+JSON.stringify({route:new URL(url).pathname,status:res.status}));return res;}}},dispose:async()=>{disposed++}})});phase='POSTIMAGE';
  assert.equal(disposed,1);assert.equal(external,0);assert.ok(result.calls<=40);assert.equal(result.postimageVerified,true);
  for(const k of Object.keys(expectedRuntimePostimage))assert.throws(()=>verifyRuntimePostimage({...expectedRuntimePostimage,[k]:-1}),/POSTIMAGE/);
  assert.throws(()=>verifyRuntimePostimage({...expectedRuntimePostimage,unexpected:1}),/POSTIMAGE/);
  assert.equal((await db.prepare('SELECT balance_yen FROM ledger_rows').first()).balance_yen,0);
  assert.equal((await db.prepare("SELECT COUNT(*) AS n FROM operation_audit WHERE operation='developer.shared_denied'").first()).n,6);
  assert.equal((await db.prepare("SELECT COUNT(*) AS n FROM members WHERE active=1 AND is_admin=1").first()).n,1);
  console.log('GEN187 fixed scenario local workerd PASS '+JSON.stringify({calls:result.calls,checks:result.checks,counters:result.counters,postimageVerified:result.postimageVerified,external}));
 }catch(e){console.error('GEN187_LOCAL_PHASE '+phase);throw e;}finally{if(mf)await mf.dispose();fs.rmSync(dir,{recursive:true,force:true})}
})().catch(e=>{console.error(/^ISOLATED_SCENARIO_[A-Z_]+$/.test(e?.message)?e.message:'GEN187_LOCAL_FAILED');process.exitCode=1});}
