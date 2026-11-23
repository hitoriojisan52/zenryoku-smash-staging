'use strict';

// Phase100: GitHub-only archival guard. No network, tokens, Worker, D1, GAS or LINE.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const archived = {
  'd1-phase95-individual-admin-gate.yml': ['offline-preflight', 'new-worker-readonly-cloudflare'],
  'd1-phase96-one-worker-native-cron.yml': ['phase96-offline-guard', 'phase96-real-isolated-native-cron'],
  'd1-phase97-postdeploy-readonly.yml': ['offline-diag-guard', 'live-readonly'],
  'd1-phase98-resume-and-cleanup.yml': ['phase98-offline', 'phase98-live-once'],
  'd1-phase99-postdelete-recovery.yml': ['phase99-offline', 'phase99-real-postdelete-backup-restore'],
};

function verifyArchivedWorkflow(name, source, expectedJobs) {
  const jobsStart = source.indexOf('\njobs:\n');
  assert(jobsStart > 0, name + ': missing root jobs');
  const header = source.slice(0, jobsStart);
  assert.match(header, /^on:\s*$/m, name + ': root on trigger required');
  assert.match(header, /^  pull_request:\s*$/m, name + ': PR offline review required');
  assert.doesNotMatch(header, /^  (push|schedule|workflow_dispatch|repository_dispatch|workflow_run):/m,
    name + ': historical fixture must not be triggered by main/dispatch/schedule');
  const body = source.slice(jobsStart + '\njobs:\n'.length);
  const blocks = [...body.matchAll(/^  ([a-zA-Z0-9_-]+):\s*$/gm)];
  const actualNames = blocks.map(m => m[1]).sort();
  assert.deepEqual(actualNames, [...expectedJobs].sort(), name + ': unexpected extra or missing job');
  const remoteJobs = [];
  for (let i = 0; i < blocks.length; i += 1) {
    const start = blocks[i].index;
    const end = i + 1 < blocks.length ? blocks[i + 1].index : body.length;
    const job = body.slice(start, end);
    const jobName = blocks[i][1];
    if (/^    environment:\s*d1-staging\s*$/m.test(job)) {
      remoteJobs.push(jobName);
      const conditions = job.match(/^    if:.*$/gm) || [];
      assert.deepEqual(conditions, ['    if: ${{ false }}'],
        name + ': retired Cloudflare job must have an unconditional false gate');
    }
  }
  assert.equal(remoteJobs.length, 1, name + ': exactly one retired remote environment job expected');
  assert.equal(remoteJobs[0], expectedJobs[1], name + ': remote job identity drift');
}

// Negative fixtures prevent accidental relaxation of the static retirement contract.
const firstName = Object.keys(archived)[0];
const firstSource = fs.readFileSync(path.join(root, '.github/workflows', firstName), 'utf8');
verifyArchivedWorkflow(firstName, firstSource, archived[firstName]);
assert.throws(
  () => verifyArchivedWorkflow(firstName,
    firstSource.replace('    if: ${{ false }}', '    if: ${{ true }}'), archived[firstName]),
  /unconditional false/,
);
assert.throws(
  () => verifyArchivedWorkflow(firstName,
    firstSource.replace('  pull_request:', '  push:\n    branches: [main]\n  pull_request:'), archived[firstName]),
  /must not be triggered/,
);
assert.throws(
  () => verifyArchivedWorkflow(firstName,
    firstSource + '\n  unexpected-live:\n    runs-on: ubuntu-latest\n    environment: d1-staging\n', archived[firstName]),
  /unexpected extra/,
);
for (const [name, expectedJobs] of Object.entries(archived)) {
  const source = fs.readFileSync(path.join(root, '.github/workflows', name), 'utf8');
  verifyArchivedWorkflow(name, source, expectedJobs);
}
console.log('PHASE100_FIVE_RETIRED_CLOUDFLARE_FIXTURE_WORKFLOWS_OFFLINE_PASS');
