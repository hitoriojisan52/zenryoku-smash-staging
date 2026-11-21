#!/usr/bin/env node
'use strict';
/** Phase38 read-only static contract validation. No remote access or secrets. */
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
const catalog=JSON.parse(read('d1-staging/phase5/route-catalog.json'));
const matrix=JSON.parse(read('d1-staging/phase38/api-domain-map.json'));
const schema=read('d1-staging/phase38/app-native-candidate.sql');
const ddl=read('d1-staging/migrations/0002_business_skeleton.sql');
const worker=read('cloudflare-worker/worker.js');
const gas=read('gas-staging/コード.gs');

assert.equal(matrix.phase,38);
assert.equal(matrix.coverage,47);
assert.equal(matrix.routes.length,47);
assert.deepEqual(matrix.routes.map(x=>[x.path,x.operation]),
  catalog.routes.map(x=>[x.path,x.op]));
assert.equal(new Set(matrix.routes.map(x=>x.path)).size,47);
assert.equal(matrix.cutoverStatus,'NOT_APPROVED');
const available=new Set([...ddl.matchAll(/CREATE TABLE IF NOT EXISTS (\w+)\s*\(/g)].map(m=>m[1]));
assert.equal(available.size,20);
const domains=new Set(['identity','participation','collection','accounting',
  'schedule','visitors','matches']);
for(const item of matrix.routes){
  assert.ok(domains.has(item.domain),item.operation);
  assert.equal(item.routing,'GAS_ONLY',item.operation);
  assert.equal(item.cutoverApproved,false,item.operation);
  assert.ok(item.candidateTables.length>0,item.operation);
  for(const table of item.candidateTables)
    assert.ok(available.has(table),item.operation+' -> '+table);
  assert.ok(item.access,item.operation);
}
const keyed=Object.fromEntries(matrix.routes.map(x=>[x.operation,x]));
assert.match(keyed.overview.access,/side effect/);
assert.match(keyed['match.guest.get'].access,/guest capability/);
assert.match(keyed['stage.selfRole'].access,/staging-only/);
for(const critical of ['schedule.change','ledger.change','payment.set','cash.save',
                      'match.operation','member.manage.withdraw']){
  assert.equal(keyed[critical].routing,'GAS_ONLY');
}
assert.match(worker,/verifyLineToken\(tokenMatch\[1\],env.LINE_LOGIN_CHANNEL_ID\)/);
assert.match(worker,/fetchGasOnce\(env.GAS_WEB_APP_URL/);
assert.doesNotMatch(worker,/ZENRYOKU_STAGE_DB|D1_PILOT_ENABLED/);
assert.match(gas,/function ledgerChronologyCompare_\(/);
assert.match(gas,/function balanceRecalc_\(/);
assert.match(gas,/if\(rows\.some\(function\(r\)\{return r\.date===data\.date;\}\)\)/);
assert.match(gas,/rowId:'P-'\+id,kind:'practice'/);
assert.match(schema,/CREATE UNIQUE INDEX IF NOT EXISTS ux_p38_one_opening/);
assert.match(schema,/CREATE UNIQUE INDEX IF NOT EXISTS ux_p38_practice_date/);
assert.match(schema,/WHEN 'opening' THEN 0 WHEN 'practice' THEN 1/);
assert.doesNotMatch(schema,/\bINSERT\s+INTO\b/i);
assert.doesNotMatch(schema,/\bDROP\s+TABLE\b/i);
assert.doesNotMatch(schema,/\bDELETE\s+FROM\b/i);
assert.doesNotMatch(schema,/source_provenance|legacy_sheet|original_g_value/);
assert.ok(!fs.existsSync(path.join(root,'d1-staging/migrations/0003_app_native.sql')),
  'Candidate must not silently become a remotely applied migration');
console.log('PASS phase38: 47/47 current app APIs mapped to 20 candidate domain tables; '
  +'GAS_ONLY, app-native design isolated from Cloudflare D1 migrations');
