'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {createHash}=require('node:crypto');
const {pathToFileURL}=require('node:url');
const ROOT=path.resolve(__dirname,'..');
const mainSource=fs.readFileSync(path.join(ROOT,
 'scripts/d1-phase93-disposable-native-cron.cjs'),'utf8');
const src=fs.readFileSync(path.join(ROOT,
 'd1-staging/phase93/ephemeral-native-scheduled-worker.mjs'),'utf8');
const ddl=fs.readFileSync(path.join(ROOT,
 'd1-staging/phase93/ephemeral-only-schema.sql'),'utf8');
const workflow=fs.readFileSync(path.join(ROOT,
 '.github/workflows/d1-phase93-disposable-native-cron.yml'),'utf8');
const router=JSON.parse(fs.readFileSync(path.join(ROOT,
 'd1-staging/phase38/api-domain-map.json'),'utf8'));
async function main(){
 const {config,dbNames,selfTest}=require('../scripts/d1-phase93-disposable-native-cron.cjs');
 selfTest();
 assert.equal(dbNames('45090000001-1').worker,'zs-p93-45090000001-1-worker');
 for(const v of ['original','main','production','staging-api']) {
  assert(!dbNames('45090000001-1').worker.includes(v));
 }
 assert(router.routes.length===47);
 assert(router.routes.every(x=>x.routing==='GAS_ONLY'&&x.cutoverApproved===false));
 for(const name of ['z_p93_practice','z_p93_ledger','z_p93_audit','z_p93_tick'])
  assert(ddl.includes('CREATE TABLE '+name));
 for(const name of ['z_p93_after_publish','z_p93_reject_audit','z_p93_block_later_confirmed'])
  assert(ddl.includes('CREATE TRIGGER '+name));
 for(const name of [
   'D1_STAGE_DATABASE_ID','D1_STAGE_API_TOKEN',
   'D1_PHASE45_SCOPED_WORKER_TOKEN',
   'GITHUB_REPOSITORY','GITHUB_REF','GITHUB_RUN_ID',
   'GITHUB_RUN_ATTEMPT'
 ])assert(mainSource.includes(name),'main push preflight lacks '+name);
 for(const signal of [
   "stateWorker.text.includes(OWNER)",
   "assert.equal(stateWorker.status,404",
   "await invariant(tok,c)",
   "await invariant(e.D1_STAGE_API_TOKEN,c)",
   "PHASE93_ORIGINAL_TWO_D1_READONLY_PRECHECK_PASS",
   "PHASE93_EPHEMERAL_CLEANUP_AND_ORIGINAL_TWO_D1_PASS",
   "workerAttempt=true",
   "if(!clean)save(",
   "RUN_ID_NAME_TOO_LONG",
   "'--no-schema'",
   "snapshot(tok,restoreId)",
   "PHASE93_CRON_TRIGGER_CONFIGURED_BUT_INVOCATION_NOT_OBSERVED_NO_GO"
 ])assert(mainSource.includes(signal),'required scope checkpoint missing '+signal);
 assert(!mainSource.includes('DELETE FROM members'));
 assert(!mainSource.includes("'/d1/database/'+c.original"));
 assert(!mainSource.includes("wrangler(['deploy','--config',disabledConfig"));
 assert(workflow.includes("on:"));
 assert(workflow.includes("pull_request:"));
 assert(workflow.includes("push:"));
 assert(workflow.includes("environment: d1-staging"));
 assert(workflow.includes("github.event_name == 'push'"));
 assert(workflow.includes("github.ref == 'refs/heads/main'"));
 assert(workflow.includes("if: always() && steps.gate.outputs.ready == 'true'"));
 for(const forbidden of ["cloudflare-worker/worker.js","gas-staging/コード.gs",
   "LINE_LOGIN_CHANNEL_ID", "GAS_SHARED_SECRET"])assert(!workflow.includes(forbidden));
 assert(src.includes('async scheduled('));
 assert(src.includes('ctx.waitUntil(task)'));
 assert(src.includes("triggers")===false); // only runner config owns cron
 assert(src.includes("'SYN-P93-'+env.P93_RUN_MARK+'-TICK'"));
 assert(src.includes("action TEXT")==false);
 assert(src.includes("OP_ID_REUSE"));
 assert(src.includes("TRANSACTION_ABORT"));
 assert(src.includes("new RegExp('^SYN-P93-'"));
 const mod=await import(pathToFileURL(path.join(ROOT,
   'd1-staging/phase93/ephemeral-native-scheduled-worker.mjs')).href);
 assert.equal(mod.P93_OWNER,'ZS_P93_DISPOSABLE_ONLY_20261123');
 let reads=0;
 const h='SYN_ph93_runner_only_fake_auth_token_12345678901234567890';
 const env={P93_OWNER:mod.P93_OWNER,P93_RUN_MARK:'45090000001-1',
  P93_AUTH_HASH:createHash('sha256').update(h).digest('hex'),
  P93_NEW_DB:{prepare(){reads++;throw Error('DB_NOT_ALLOWED_IN_DENIAL_PATH')}}};
 const bad=new Request('https://fake.example.com/p93/status',{
  headers:{'x-p93-probe-key':'bad-token'}
 });
 const blocked=await mod.default.fetch(bad,env);
 assert.equal(blocked.status,404);
 assert.equal(reads,0);
 const spoof=new Request('https://fake.example.com/p93/manual',{
  method:'POST',headers:{'x-p93-probe-key':h,'content-type':'application/json'},
  body:JSON.stringify({asOf:'2026-11-25',expectedVersion:1,
   id:'SYN-P93-45090000001-1-MANUAL',
   mode:'manual',operationId:'SYN-P93-45090000001-1-SPOOF',
   syntheticRole:'SYN-MEMBER'})
 });
 const refused=await mod.default.fetch(spoof,env);
 assert.equal(refused.status,403);
 assert.equal(reads,0);
 await mod.default.scheduled({scheduledTime:Date.now()},
  {...env,P93_OWNER:'INVALID'},{waitUntil(){throw Error('SHOULD_NOT_CALL')}});
 assert.equal(reads,0);
 console.log('PHASE93_STRICT_MAIN_PUSH_AND_RUN_OWNED_RESOURCE_SAFETY_PASS');
 console.log('PHASE93_REAL_WORKER_SOURCE_OFFLINE_AUTH_AND_ROLE_SPOOF_DENY_PASS');
 console.log('PHASE93_FAKE_SQL_TRIGGER_ATOMIC_AUDIT_GUARDS_AND_47_GAS_ONLY_PASS');
 console.log('PHASE93_NO_EXISTING_D1_WORKER_GAS_LINE_OR_PRODUCTION_CHANGES_OFFLINE');
}
main().catch(e=>{console.error(e);process.exitCode=1;});
