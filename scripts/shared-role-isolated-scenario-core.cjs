'use strict';
// Pure fixed scenario shared by private transport and Workflow; no Node APIs.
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
const runtimePostimageSql="SELECT (SELECT COUNT(*) FROM members) AS members, (SELECT COUNT(*) FROM members WHERE member_id='M-iso-owner' AND active=1 AND is_admin=1) AS owner, (SELECT COUNT(*) FROM members WHERE member_id='M-iso-member' AND active=1 AND is_admin=0) AS member, (SELECT COUNT(*) FROM app_shared_role_state) AS roles, (SELECT COUNT(*) FROM app_shared_role_state WHERE member_id='M-iso-member' AND role_version=2 AND elevated=0 AND formal_admin=0 AND duty_override=0) AS roleRestored, (SELECT COUNT(*) FROM app_shared_role_config WHERE singleton_key='shared-role' AND pin_version=1) AS config, (SELECT COUNT(*) FROM app_shared_role_config) AS configs, (SELECT COUNT(*) FROM app_developer_accounts) AS legacy, (SELECT COUNT(*) FROM app_shared_role_demotion_witness)+(SELECT COUNT(*) FROM app_shared_role_legacy_witness) AS witnesses, (SELECT COUNT(*) FROM ledger_rows) AS ledgerRows, (SELECT COUNT(*) FROM ledger_rows WHERE row_id='ISO-OPEN' AND ledger_date='2026-12-06' AND income_yen=0 AND expense_yen=0 AND balance_yen=0 AND kind='opening' AND status='confirmed' AND version=1 AND created_by_member_id='M-iso-owner') AS ledgerUnchanged, (SELECT COUNT(*) FROM operation_audit WHERE operation='developer.shared_setup' AND actor_member_id='M-iso-owner') AS setupAudit, (SELECT COUNT(*) FROM operation_audit WHERE operation='developer.shared_role' AND actor_member_id='M-iso-member' AND target_id='M-iso-member') AS roleAudit, (SELECT COUNT(*) FROM operation_audit WHERE operation='developer.shared_denied') AS deniedAudit, (SELECT COUNT(*) FROM operation_audit WHERE operation='developer.shared_denied' AND actor_member_id='M-iso-owner' AND json_extract(result_json,'$.response.reason')='last_admin') AS lastAdminAudit, (SELECT COUNT(*) FROM operation_audit WHERE operation='developer.shared_denied' AND actor_member_id='M-iso-member' AND json_extract(result_json,'$.response.reason')='credential') AS credentialAudit, (SELECT COUNT(*) FROM operation_audit WHERE operation_id IN ('ISO-ADMIN','ISO-OPEN-OP')) AS initialAudit";
const expectedRuntimePostimage=Object.freeze({members:2,owner:1,member:1,roles:1,roleRestored:1,config:1,configs:1,legacy:0,witnesses:0,ledgerRows:1,ledgerUnchanged:1,setupAudit:1,roleAudit:2,deniedAudit:6,lastAdminAudit:1,credentialAudit:5,initialAudit:2});
function verifyRuntimePostimage(row){
 check(row&&Object.keys(row).length===Object.keys(expectedRuntimePostimage).length&&Object.entries(expectedRuntimePostimage).every(([k,v])=>row[k]===v),'POSTIMAGE');
 return true;
}
module.exports={fixedScenario,runtimePostimageSql,expectedRuntimePostimage,verifyRuntimePostimage};
