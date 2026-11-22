#!/usr/bin/env node
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {load,evaluate,withinRepository}=require('../scripts/d1-phase78-readiness-report.cjs');
const root=path.resolve(__dirname,'..');
const routes=JSON.parse(fs.readFileSync(
  path.join(root,'d1-staging/phase38/api-domain-map.json'),'utf8'));
const clone=x=>JSON.parse(JSON.stringify(x));
function rejects(fn,reason) {assert.throws(fn,undefined,reason);}
const manifest=load();
const result=evaluate(manifest,routes);
assert.equal(result.decision,'NO_GO');
assert.equal(result.readOnly,true);
assert.equal(result.businessRoutes,47);
assert.equal(result.routing,'GAS_ONLY');
assert.equal(result.legacyImportPermitted,false);
assert.equal(result.cutoverApproved,false);
assert.equal(result.productionApproved,false);
assert.equal(result.recoveryGoAuthorized,false);
assert.equal(result.realIdentityVerifiedForNewApp,false);
assert.equal(result.pendingGateCount,10);
assert.equal(result.channelsCheckedThisPhase,0);
assert.ok(result.evidenceCounts.synthetic_candidate>=4);
assert.equal(result.evidenceCounts.isolated_real_previously_observed,2);
assert.equal(result.unauthorizedActions.length,10);

for(const [reason,mutation] of [
  ['cutover enabled',x=>x.cutoverApproved=true],
  ['recovery go',x=>x.recoveryGoAuthorized=true],
  ['sheets migration',x=>x.legacySheetImportAllowed=true],
  ['fixture promoted to production',x=>x.fixturesAreProductionProof=true],
  ['fake production observed',x=>x.evidence[2].classification='production_verified'],
  ['real channel falsely checked',x=>x.channels[1].phase78='success'],
  ['approved gate without review',x=>x.pendingGates[1].status='approved'],
  ['missing identity gate',x=>x.pendingGates.pop()],
  ['missing authorization denial',x=>x.neverAuthorize.pop()],
  ['duplicate evidence',x=>x.evidence.push(clone(x.evidence[0]))],
  ['path escape',x=>x.evidence[0].source='../private.env'],
  ['wrong source path',x=>x.evidence[0].source='docs/not-a-real-file.md'],
]) {
  const m=clone(manifest); mutation(m);
  rejects(()=>evaluate(m,routes),reason);
}
for(const [reason,mutation] of [
  ['only 46 routes',x=>x.routes.pop()],
  ['GAS_ONLY changed',x=>x.routes[0].routing='D1_ONLY'],
  ['cutover bit approved',x=>x.routes[0].cutoverApproved=true],
  ['route duplicate',x=>x.routes[1].path=x.routes[0].path],
  ['global cutover approved',x=>x.cutoverStatus='APPROVED'],
]) {
  const c=clone(routes);mutation(c);
  rejects(()=>evaluate(manifest,c),reason);
}
rejects(()=>withinRepository('/tmp/secret'), 'absolute path denied');
rejects(()=>withinRepository('docs/../somewhere'), 'traversal denied');

// This new readiness code must never add an operational deployment, remote
// API call, live secret fetch, or business route mutation.
const source=fs.readFileSync(path.join(root,'scripts/d1-phase78-readiness-report.cjs'),'utf8');
for(const forbidden of [
  'fetch(', 'https.request(', 'child_process', 'execSync(', 'spawn(',
  'writeFileSync(', 'D1Database', 'wrangler deploy', 'DriveApp',
  'bootstrapAdmin(', 'uploadReceipt('
]) assert.equal(source.includes(forbidden),false,'unexpected side effect: '+forbidden);
const docs=fs.readFileSync(path.join(root,'docs/D1_PHASE78_READINESS_GAP_AND_APPROVAL_MATRIX.md'),'utf8');
for(const line of [
  '47 API', 'GAS_ONLY', '旧Sheets', '実LINE', 'RPO/RTO',
  '元2実D1', '本番', 'No-Go', '第42工程', '第45工程',
  'Phase76', 'Phase77', 'Issue #378'
]) assert.ok(docs.includes(line), 'missing documented boundary: '+line);
console.log('PHASE78_READ_ONLY_EVIDENCE_CONTRACT_AND_47_GAS_ONLY_PASS');
console.log('PHASE78_NO_GO_TAMPERED_APPROVALS_AND_10_PENDING_GATES_PASS');
console.log('PHASE78_NO_REAL_LINE_D1_GAS_DRIVE_OR_PRODUCTION_MUTATION');
