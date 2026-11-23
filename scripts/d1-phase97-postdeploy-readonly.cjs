#!/usr/bin/env node
'use strict';
// Phase97: strictly GET and SELECT only. Investigate user-approved disposable
// Phase96 Worker after live deploy and fail-closed postdeploy binding check.
// Do not print raw scripts, bindings, secrets, D1 row contents, or credentials.
const assert=require('node:assert/strict');
const {checkIdentity,compare,sourceSQL,fixtureSQL}=
 require('./d1-phase14-readonly-postcheck.cjs');
const ACCOUNT='5817f07a73dbb56011012074ce1b11c5';
const WORKER='zenryoku-smash-p94-native-cron-fixture-stage';
const OLD='zenryoku-smash-p96-45088542595-native';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const WROOT='/workers/scripts/'+WORKER;
const WPATHS=new Set([WROOT,WROOT+'/settings',WROOT+'/schedules',WROOT+'/secrets']);
function config(e){
 assert.equal(e.GITHUB_REPOSITORY,'hitoriojisan52/zenryoku-smash-staging');
 assert.equal(e.GITHUB_REF,'refs/heads/main');
 assert.equal(e.GITHUB_EVENT_NAME,'push');
 assert.equal(e.D1_STAGE_ACCOUNT_ID,ACCOUNT);
 assert.equal(e.P95_PREFLIGHT_ENABLED,'true');
 assert.match(e.D1_STAGE_DATABASE_ID||'',UUID);
 assert.match(e.GITHUB_RUN_ID||'',/^[1-9][0-9]{7,19}$/);
 assert.ok((e.D1_STAGE_API_TOKEN||'').length>20);
 assert.ok((e.D1_PHASE95_SCOPED_WORKER_ADMIN_TOKEN||'').length>20);
 return {base:e.D1_STAGE_DATABASE_ID.toLowerCase(),
  d1Token:e.D1_STAGE_API_TOKEN,workerToken:e.D1_PHASE95_SCOPED_WORKER_ADMIN_TOKEN};
}
function endpoint(method,url,sql,owned){
 if(url.startsWith('/workers/')){
  assert.equal(method,'GET','P97_WORKER_GET_ONLY');
  assert(WPATHS.has(url),'P97_ONLY_SCOPED_WORKER_READ');
  return;
 }
 if(url==='/d1/database?per_page=100&page=1'){
  assert.equal(method,'GET');return;
 }
 const match=/^\/d1\/database\/([0-9a-f-]{36})\/query$/.exec(url);
 assert(match,'P97_D1_QUERY_READ_ONLY');
 assert.equal(method,'POST');
 assert.ok(owned.includes(match[1]),'P97_D1_ID_NOT_BASE_OR_NEW_SYN');
 assert.ok(typeof sql==='string'&&/^SELECT\s/i.test(sql)&&!sql.includes(';'),
  'P97_SELECT_ONLY');
}
async function request(method,route,token,sql,params=[],ids=[]){
 endpoint(method,route,sql,ids);
 const res=await fetch('https://api.cloudflare.com/client/v4/accounts/'+ACCOUNT+route,{
  method,redirect:'error',signal:AbortSignal.timeout(25000),
  headers:{authorization:'Bearer '+token,accept:'application/json',
   ...(sql?{'content-type':'application/json'}:{})},
  ...(sql?{body:JSON.stringify({sql,params})}:{})
 });
 if(res.status!==200)throw Error('P97_READONLY_HTTP_'+res.status);
 if(route===WROOT)return await res.text();
 const body=await res.json().catch(()=>null);
 assert.equal(body?.success,true,'P97_READONLY_API_FAILURE');
 return body;
}
async function select(token,id,sql,ids,params=[]){
 const r=await request('POST','/d1/database/'+id+'/query',token,sql,params,ids);
 assert.equal(r.result?.length,1);
 assert.equal(r.result[0].success,true);
 return r.result[0].results;
}
function summarizeWorker(settings,schedules,secrets,source,newId){
 assert.ok(Array.isArray(settings?.result?.bindings),'P97_BINDINGS_UNOBSERVABLE');
 assert.ok(Array.isArray(schedules?.result?.schedules),'P97_CRON_UNOBSERVABLE');
 assert.ok(Array.isArray(secrets?.result),'P97_SECRETS_UNOBSERVABLE');
 const bindings=settings.result.bindings;
 const known=bindings.filter(x=>['P96_RUN_DB','P96_DISPOSABLE_ONLY'].includes(x.name));
 const d1=bindings.find(x=>x.name==='P96_RUN_DB');
 const variable=bindings.find(x=>x.name==='P96_DISPOSABLE_ONLY');
 return {
  sourceMarkerPresent:source.includes('ZS_PHASE96_ACTIVE_20261123'),
  bindingCount:bindings.length,
  d1BindingPresent:Boolean(d1),
  d1BindingType:d1?.type==='d1',
  d1BindingUuidMatches:(d1?.id||d1?.database_id)===newId,
  fixtureVarPresent:Boolean(variable),
  fixtureVarType:variable?.type==='plain_text',
  fixtureVarValueMatches:variable?.text==='SYN-P96-FIXTURE-ONLY',
  unknownBindingCount:bindings.length-known.length,
  cronCount:schedules.result.schedules.length,
  exactTestCron:schedules.result.schedules.length===1&&
   schedules.result.schedules[0].cron==='* * * * *',
  secretsCount:secrets.result.length
 };
}
async function main(e=process.env){
 const c=config(e);
 const all=(await request('GET','/d1/database?per_page=100&page=1',c.d1Token)).result;
 assert(Array.isArray(all)&&all.length===3,'P97_EXPECT_ORIGINAL_TWO_PLUS_ONE_SYN_D1');
 const row=all.filter(x=>x.name===OLD);
 assert.equal(row.length,1,'P97_EXPECT_EXACT_PREVIOUS_RUN_ID');
 const newId=row[0].uuid?.toLowerCase();
 assert.match(newId||'',UUID);
 const old=all.filter(x=>x.name!==OLD);
 const fixture=checkIdentity(old,c.base);
 const ids=[c.base,fixture.toLowerCase(),newId];
 const a=(await select(c.d1Token,c.base,sourceSQL(),ids))[0];
 const b=(await select(c.d1Token,fixture,fixtureSQL(),ids))[0];
 compare(a,b);
 console.log('PHASE97_ORIGINAL_TWO_D1_READ_ONLY_INVARIANT_PASS');
 const [source,settings,schedules,secrets]=await Promise.all([
  request('GET',WROOT,c.workerToken),
  request('GET',WROOT+'/settings',c.workerToken),
  request('GET',WROOT+'/schedules',c.workerToken),
  request('GET',WROOT+'/secrets',c.workerToken)
 ]);
 const info=summarizeWorker(settings,schedules,secrets,source,newId);
 console.log('PHASE97_REAL_SCOPED_WORKER_READ_ONLY_SHAPE: '+JSON.stringify(info));
 const queries={
  practices:'SELECT COUNT(*) AS n FROM p93_practices',
  enabled:'SELECT COUNT(*) AS n FROM p93_practices WHERE enabled=1',
  audit:'SELECT COUNT(*) AS n FROM p93_audit',
  heartbeat:"SELECT COUNT(*) AS n FROM p93_audit WHERE practice_id='SYN-P93-SCHEDULED-EVENT'",
  ledger:'SELECT COUNT(*) AS n FROM p93_ledger',
  race:'SELECT COUNT(*) AS n FROM p96_race_probe'
 };
 const counts={};
 for(const [k,q] of Object.entries(queries)){
  const rows=await select(c.d1Token,newId,q,ids);
  assert.equal(rows.length,1);counts[k]=Number(rows[0].n);
 }
 console.log('PHASE97_SYN_NATIVE_D1_READONLY_COUNTS: '+JSON.stringify(counts));
 console.log('PHASE97_NO_WORKER_NO_D1_MUTATION_PERFORMED');
}
function selfTest(){
 const env={GITHUB_REPOSITORY:'hitoriojisan52/zenryoku-smash-staging',
  GITHUB_REF:'refs/heads/main',GITHUB_EVENT_NAME:'push',
  GITHUB_RUN_ID:'45088542595',P95_PREFLIGHT_ENABLED:'true',
  D1_STAGE_ACCOUNT_ID:ACCOUNT,D1_STAGE_DATABASE_ID:'11111111-2222-4333-8444-555555555555',
  D1_STAGE_API_TOKEN:'synthetic_token_not_real_01',
  D1_PHASE95_SCOPED_WORKER_ADMIN_TOKEN:'synthetic_token_not_real_02'};
 assert.equal(config(env).base,env.D1_STAGE_DATABASE_ID);
 for(const [k,v] of [['GITHUB_REF','refs/heads/other'],['P95_PREFLIGHT_ENABLED','false'],
  ['D1_STAGE_ACCOUNT_ID','bad']])assert.throws(()=>config({...env,[k]:v}));
 assert.throws(()=>endpoint('DELETE',WROOT));
 assert.throws(()=>endpoint('PUT',WROOT+'/schedules'));
 assert.throws(()=>endpoint('GET','/workers/scripts/zenryoku-smash-staging-api'));
 assert.throws(()=>endpoint('POST','/d1/database/11111111-2222-4333-8444-555555555555/query',
  'DELETE FROM p93_practices', [env.D1_STAGE_DATABASE_ID]));
 const info=summarizeWorker({result:{bindings:[
  {type:'d1',name:'P96_RUN_DB',id:'newid'},
  {type:'plain_text',name:'P96_DISPOSABLE_ONLY',text:'SYN-P96-FIXTURE-ONLY'}
 ]}},{result:{schedules:[{cron:'* * * * *'}]}},{result:[]},
 'ZS_PHASE96_ACTIVE_20261123', 'newid');
 assert.equal(info.bindingCount,2);
 assert.equal(info.unknownBindingCount,0);
 assert.equal(info.fixtureVarValueMatches,true);
 assert.equal(info.d1BindingUuidMatches,true);
 assert.equal(info.exactTestCron,true);
 assert.equal(info.secretsCount,0);
 console.log('PHASE97_ONLY_GET_AND_SELECT_SCOPED_WORKER_AND_SYN_D1_TEST_PASS');
 console.log('PHASE97_EXPECTED_D1_PLUS_PLAIN_TEXT_TWO_BINDING_SHAPE_MOCK_PASS');
}
if(process.argv[2]==='self-test')selfTest();
else if(process.argv[2]==='run')main().catch(err=>{console.error('P97_READONLY_NO_GO: '+String(err.message).slice(0,120));process.exitCode=1});
else{console.error('P97_ONLY_SELF_TEST_OR_RUN');process.exitCode=1}
