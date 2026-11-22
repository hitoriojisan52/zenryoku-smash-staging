#!/usr/bin/env node
'use strict';
/**
 * Phase78 OFFLINE READ-ONLY readiness evidence gate.
 * No network/Cloudflare/LINE/Drive API, no secrets, no deploy or DB mutations.
 * This can show historical independent fixture evidence; it NEVER says GO.
 */
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const ROOT = path.resolve(__dirname, '..');
const MANIFEST = path.join(ROOT, 'd1-staging/phase78/readiness-evidence.json');
const VALID_CLASSES = new Set([
  'current_source_contract','approved_policy','synthetic_candidate',
  'isolated_real_previously_observed','documented_prior_only'
]);
const GATE_STATUSES = new Set(['not_verified','needs_separate_user_approval']);
const PHASE78_CHANNEL = new Set(['not_checked','not_run','not_touched','requires_pr_run']);
const REQUIRED_DENIALS = [
  'restore','claim_reset','upload_retry','witness_retry','automatic_resume',
  'pii_access','evidence_purge','legacy_import','business_cutover',
  'production_deploy'
];
const REQUIRED_GATES = [
  'live_oidc_same_origin','bootstrap_admin','opening_amount_date',
  'business_api_d1_cutover','third_party_auditor_identity',
  'real_anchor_key_management','receipt_consistency','retention_and_privacy',
  'rpo_rto_disaster_recovery','production_release'
];

function withinRepository(file) {
  assert.equal(typeof file, 'string');
  assert.match(file, /^[a-zA-Z0-9_.-]+(?:\/[a-zA-Z0-9_.-]+)*$/);
  // A segment that consists solely of dots is not a repository file name.
  // Reject traversal even when path.resolve() would remain within ROOT.
  assert.equal(file.split('/').every(segment => segment !== '.' && segment !== '..'), true);
  const resolved = path.resolve(ROOT, file);
  assert.equal(resolved.startsWith(ROOT + path.sep), true);
  // Reject a repository symlink resolving outside the checked-out worktree.
  const real = fs.realpathSync(resolved);
  assert.equal(real.startsWith(ROOT + path.sep), true);
  return real;
}
function load() {
  return JSON.parse(fs.readFileSync(MANIFEST, 'utf8'));
}
function evaluate(manifest = load(), routeCatalog = JSON.parse(fs.readFileSync(
  withinRepository('d1-staging/phase38/api-domain-map.json'), 'utf8'))) {
  assert.equal(manifest.schemaVersion,1);
  assert.equal(manifest.phase,78);
  assert.equal(manifest.issue,378);
  assert.equal(manifest.readOnly,true);
  assert.equal(manifest.cutoverApproved,false);
  assert.equal(manifest.recoveryGoAuthorized,false);
  assert.equal(manifest.legacySheetImportAllowed,false);
  assert.equal(manifest.fixturesAreProductionProof,false);
  assert.equal(routeCatalog.coverage,47);
  assert.equal(routeCatalog.cutoverStatus,'NOT_APPROVED');
  assert.equal(routeCatalog.routes.length,47);
  const paths = new Set();
  for(const route of routeCatalog.routes) {
    assert.equal(typeof route.path,'string');
    assert.equal(route.path.startsWith('/api/'),true);
    assert.equal(route.routing,'GAS_ONLY');
    assert.equal(route.cutoverApproved,false);
    assert.equal(paths.has(route.path),false);
    paths.add(route.path);
  }
  assert.equal(paths.size,47);
  assert.ok(Array.isArray(manifest.evidence) && manifest.evidence.length>=10);
  const ids = new Set();
  const classes = {};
  for(const item of manifest.evidence) {
    assert.match(item.id,/^[a-z0-9_]+$/);
    assert.equal(ids.has(item.id),false);
    ids.add(item.id);
    assert.equal(VALID_CLASSES.has(item.classification),true);
    assert.ok(item.scope && typeof item.scope==='string');
    const location=withinRepository(item.source);
    assert.equal(fs.statSync(location).isFile(),true);
    classes[item.classification]=(classes[item.classification]||0)+1;
  }
  assert.equal(ids.has('current_business_routes'),true);
  assert.equal(ids.has('initial_admin_opening'),true);
  assert.equal(ids.has('real_line_id_token_fixture'),true);
  assert.equal(ids.has('real_native_d1_fixture'),true);
  assert.equal(ids.has('third_anchor_and_key_epoch'),true);
  assert.deepEqual(new Set(manifest.pendingGates.map(x=>x.id)),new Set(REQUIRED_GATES));
  for(const gate of manifest.pendingGates) {
    assert.equal(GATE_STATUSES.has(gate.status),true);
    assert.ok(gate.owner && gate.requires);
  }
  assert.equal(manifest.channels.length,8);
  assert.equal(new Set(manifest.channels.map(x=>x.id)).size,8);
  for(const channel of manifest.channels) {
    assert.equal(PHASE78_CHANNEL.has(channel.phase78),true);
    assert.ok(channel.meaning && typeof channel.meaning==='string');
  }
  assert.deepEqual(new Set(manifest.neverAuthorize),new Set(REQUIRED_DENIALS));
  // Conservative result derived from sources and all gates; never from client flags.
  return Object.freeze({
    phase:78, issue:378, decision:'NO_GO',
    readOnly:true, legacyImportPermitted:false,
    businessRoutes:47, routing:'GAS_ONLY',
    cutoverApproved:false, productionApproved:false,
    recoveryGoAuthorized:false, realIdentityVerifiedForNewApp:false,
    evidenceCounts:Object.freeze(classes),
    pendingGateCount:manifest.pendingGates.length,
    channelsCheckedThisPhase:0,
    unauthorizedActions:Object.freeze([...REQUIRED_DENIALS])
  });
}
if(require.main === module) {
  const summary=evaluate();
  // Only counts and gate state. No source contents, IDs, tokens or PII.
  process.stdout.write(JSON.stringify(summary,null,2)+'\n');
}
module.exports={load,evaluate,withinRepository};
