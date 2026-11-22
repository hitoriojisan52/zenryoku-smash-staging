'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const ROOT=path.resolve(__dirname,'..');
const source=fs.readFileSync(path.join(ROOT,'scripts/d1-phase93-disposable-schedule-rest.cjs'),'utf8');
const schema=fs.readFileSync(path.join(ROOT,'d1-staging/phase93/synthetic_schedule_only.sql'),'utf8');
const wf=fs.readFileSync(path.join(ROOT,'.github/workflows/d1-phase93-isolated-approved.yml'),'utf8');
const routes=JSON.parse(fs.readFileSync(path.join(ROOT,'d1-staging/phase38/api-domain-map.json'),'utf8'));
assert.equal(routes.routes.length,47);
assert(routes.routes.every(x=>x.routing==='GAS_ONLY'&&x.cutoverApproved===false));
assert.match(source,/GITHUB_EVENT_NAME,'push'/);
assert.match(source,/GITHUB_REF,'refs\/heads\/main'/);
assert.match(source,/GITHUB_RUN_ID/);
assert.match(source,/WRITE_ONLY_FRESH_DISPOSABLE_D1/);
assert.match(source,/RUN_ID_DB_ALREADY_EXISTS/);
assert.match(source,/ownershipVerified=true/);
assert.match(source,/ownershipVerified \? \[\[/);
assert.match(source,/PHASE93_MANUAL_CLEANUP_REQUIRED/);
assert.match(source,/UNEXPECTED_DATABASE_ACCOUNT_INVENTORY/);
assert.match(source,/ONLY_ORIGINAL_TWO_D1_REMAIN_PASS/);
assert.match(source,/BACKUP_RESTORE_EXACT_ROWS/);
assert.match(source,/CAS_8_WAY_WINNER_COUNT/);
assert.match(source,/EXPECTED_ATOMIC_BATCH_REJECTION/);
assert.match(source,/PHASE93_REAL_D1_REST_LINE_UNCONFIRMED_READONLY_PASS/);
assert(!source.includes('process.env.GAS_WEB_APP_URL'));
assert(!source.includes('config.GAS_WEB_APP_URL'));
assert(!source.includes('/workers/scripts/') && !source.includes('wrangler deploy'),
 'this D1-only driver must not deploy any Worker');
assert(!source.includes('D1_PHASE45_SCOPED_WORKER_TOKEN'));
const originalNames=['zenryoku-smash-staging-d1',
  'zenryoku-smash-d1-atomic-fixture-stage'];
for(const p of originalNames){
 assert(!schema.includes(p),'no real D1 identity inside fixture');
}
assert.equal((schema.match(/^CREATE TABLE /gm)||[]).length,4);
assert.match(schema,/CHECK\(changed=1\)/);
assert.doesNotMatch(schema,/CREATE TABLE (?:practices|ledger_rows|payments|operation_audit|members)\b/);
assert.doesNotMatch(schema,/\b(?:DROP|ATTACH|REPLACE|DELETE|UPDATE)\s+TABLE\b/);
assert.match(wf,/real-isolated-d1-rest:/);
assert.match(wf,/new-worker-permission-boundary:/);
assert.match(wf,/github\.event_name == 'push'/);
assert.match(wf,/github\.ref == 'refs\/heads\/main'/);
assert.match(wf,/D1_PHASE93_NEW_WORKER_ADMIN_TOKEN/);
assert.match(wf,/Do NOT substitute Phase45\/Phase41 existing per-Worker Editor token/);
assert(!wf.includes('wrangler deploy'),'no disguised deploy route');
const docs=fs.readFileSync(path.join(ROOT,'docs/D1_PHASE93_DISPOSABLE_NATIVE_AUTHORIZED_RUN.md'),'utf8');
for(const term of ['第93工程','REST','native','Worker','Cron','Secrets','GAS_ONLY',
 'バックアップ','復旧','削除','47','旧Sheets','Issue #419']){
 assert(docs.includes(term),'missing boundary '+term);
}
console.log('PHASE93_OFFLINE_GUARD_DISPOSABLE_D1_ONLY_PASS');
console.log('PHASE93_NO_OLD_D1_WRITE_NO_OLD_WORKER_DEPLOY_PASS');
console.log('PHASE93_REAL_D1_GATE_NOT_CONFUSED_WITH_NATIVE_CRON_PASS');
