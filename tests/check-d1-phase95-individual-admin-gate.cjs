'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {preflight,sourceKind,parseSettings,parseSchedules,parseSecrets,
  pathGuard,PREFIX,ACCOUNT,WORKER,selfTest}=require('../scripts/d1-phase95-precreated-worker-readonly.cjs');
const ROOT=path.resolve(__dirname,'..');
selfTest();
(async()=>{
 const e={
  GITHUB_REPOSITORY:'hitoriojisan52/zenryoku-smash-staging',
  GITHUB_REF:'refs/heads/main',GITHUB_EVENT_NAME:'push',
  D1_STAGE_ACCOUNT_ID:ACCOUNT,P95_PREFLIGHT_ENABLED:'true',
  GITHUB_RUN_ID:'45084484658',
  D1_PHASE95_SCOPED_WORKER_ADMIN_TOKEN:'synthetic_fixture_token_not_live'
 };
 const called=[];
 const replies=new Map([
  [PREFIX,"export default {async fetch(){return new Response('Hello World!')}}"],
  [PREFIX+'/settings',{success:true,result:{bindings:[]}}],
  [PREFIX+'/schedules',{success:true,result:{schedules:[]}}],
  [PREFIX+'/secrets',{success:true,result:[]}]
 ]);
 const mock=async (path,token)=>{
  assert.equal(token,e.D1_PHASE95_SCOPED_WORKER_ADMIN_TOKEN);
  called.push(path);
  return replies.get(path);
 };
 const r=await preflight(e,mock);
 assert.equal(r.status,'READ_ONLY_PREFLIGHT_PASS_NO_MUTATION');
 assert.equal(r.safeToDeploy,false,'Read-only probe cannot authorize deployment');
 assert.equal(r.ownerVerifiedFromCloudflare,false);
 assert.equal(r.source,'blank-starter');
 assert.deepEqual(called,[PREFIX,PREFIX+'/settings',PREFIX+'/schedules',PREFIX+'/secrets']);
 for(const [resource,mut] of [
  [PREFIX+'/settings',{success:true,result:{bindings:[{type:'d1',name:'EVIL'}]}}],
  [PREFIX+'/secrets',{success:true,result:[{name:'SECRET'}]}],
  [PREFIX+'/schedules',{success:true,result:{schedules:[{cron:'* * * * *'}]}}],
  [PREFIX,"export default {async fetch(){return new Response('not new')}}"]
 ]){
  const replies2=new Map(replies);replies2.set(resource,mut);
  await assert.rejects(preflight(e,(path,token)=>Promise.resolve(replies2.get(path))));
 }
 // No Worker API routes other than the new dedicated name. No deployed code
 // uses the fixed Phase45 Worker, existing staging Worker or product-Admin token.
 const disabled=fs.readFileSync(path.join(ROOT,
  'd1-staging/phase95/precreated-disabled-worker.mjs'),'utf8');
 assert.equal(sourceKind(disabled),'phase95-disabled');
 assert(disabled.includes('fixture_disabled'));
 assert(!disabled.includes('GAS_WEB_APP_URL'));
 const script=fs.readFileSync(path.join(ROOT,'scripts/d1-phase95-precreated-worker-readonly.cjs'),'utf8');
 for(const banned of ['execFileSync','wrangler deploy','GAS_WEB_APP_URL',
  'D1_PHASE45_SCOPED_WORKER_TOKEN','D1_PHASE93_NEW_WORKER_ADMIN_TOKEN',
  'D1_STAGE_API_TOKEN']){
  assert(!script.includes(banned),'unexpected old or broader operation: '+banned);
 }
 for(const method of ['PUT','PATCH','POST','DELETE'])assert.throws(()=>pathGuard(method,PREFIX));
 const routes=JSON.parse(fs.readFileSync(path.join(ROOT,'d1-staging/phase38/api-domain-map.json'),'utf8'));
 assert.equal(routes.routes.length,47);
 assert(routes.routes.every(x=>x.routing==='GAS_ONLY'&&x.cutoverApproved===false));
 const workflow=fs.readFileSync(path.join(ROOT,'.github/workflows/d1-phase95-individual-admin-gate.yml'),'utf8');
 assert(workflow.includes('D1_PHASE95_SCOPED_WORKER_ADMIN_TOKEN'));
 assert(workflow.includes('D1_PHASE95_PREFLIGHT_ENABLED'));
 // Phase100 retired this completed Worker: PR-only offline runs and unconditional live skip.
 assert(!/^  push:/m.test(workflow));
 assert(workflow.includes('    if: ${{ false }}'));
 assert(!workflow.includes("github.event_name == 'push'"));
 assert(!workflow.includes('wrangler deploy'));
 assert(!workflow.includes('D1_PHASE93_NEW_WORKER_ADMIN_TOKEN'));
 assert(!workflow.includes('D1_PHASE45_SCOPED_WORKER_TOKEN'));
 assert(!workflow.includes('D1_PHASE95_DEPLOY_ENABLED'));
 console.log('PHASE95_INDIVIDUAL_ADMIN_MOCK_READ_ONLY_REMOTE_PREFLIGHT_PASS');
 console.log('PHASE95_NO_REAL_WORKER_NO_NATIVE_CRON_NO_OLD_D1_CHANGE_PASS');
})().catch(e=>{console.error(e);process.exitCode=1});
