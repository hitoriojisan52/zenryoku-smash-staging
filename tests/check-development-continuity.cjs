#!/usr/bin/env node
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');
const file = p => fs.readFileSync(path.join(root, p), 'utf8');
const exists = p => fs.existsSync(path.join(root, p));
const required = [
  'docs/ACTIVE_TASK.md',
  'docs/DEVELOPMENT_CONTINUITY_POLICY.md',
  'docs/NEW_CHAT_START_PROMPT.md',
  'docs/SESSION_HANDOFF.md',
  'docs/SPEC_PRIORITY_POLICY.md',
  'README.md',
  '.github/pull_request_template.md',
  '.github/ISSUE_TEMPLATE/development-task.md'
];
for (const p of required) assert.ok(exists(p), 'missing continuity file: ' + p);
for (const p of ['README.md', 'docs/NEW_CHAT_START_PROMPT.md', 'docs/SESSION_HANDOFF.md']) {
  const s = file(p);
  assert.ok(s.includes('ACTIVE_TASK.md'), p + ' must link short current task');
  assert.ok(s.includes('DEVELOPMENT_CONTINUITY_POLICY.md'), p + ' must link continuity policy');
}
const active = file('docs/ACTIVE_TASK.md');
const requiredSections=['## 完了済み', '## 未完了', '## 懸念', '## 作業再開'];
const requiredTerms=['No-Go', 'ユーザー', 'GitHub', 'main', 'SESSION_HANDOFF.md'];
const validateIndex=value=>{
 for (const section of requiredSections) assert.ok(value.includes(section), 'ACTIVE_TASK missing section: ' + section);
 for (const term of requiredTerms) assert.ok(value.includes(term), 'ACTIVE_TASK missing safety/trace term: ' + term);
};
validateIndex(active);
for(const term of [...requiredSections,...requiredTerms]){
 const without=active.replaceAll(term,'__missing__');
 assert.throws(()=>validateIndex(without),/ACTIVE_TASK missing/);
}
const policy = file('docs/DEVELOPMENT_CONTINUITY_POLICY.md');
assert.ok(policy.includes('本番') && policy.includes('GitHub Actions') &&
  policy.includes('SPEC_PRIORITY_POLICY.md'), 'continuity policy must preserve contracts');

// PR scope check: verify code changes have a contemporaneous, committed handoff.
// CHANGE_LIST_FILE is emitted by the workflow. Standalone local invocation runs static checks.
const listFile = process.env.CHANGE_LIST_FILE;
if (listFile && fs.existsSync(listFile)) {
  const changed = fs.readFileSync(listFile, 'utf8').split(/\r?\n/).filter(Boolean);
  const isImplementation = p =>
    /^(gas-staging|cloudflare-worker|d1-staging|scripts|tests)\//.test(p) ||
    /^(?!docs\/|\.github\/)[^/]+\.(js|mjs|cjs|html|css)$/.test(p) ||
    /^\.github\/workflows\/.*\.ya?ml$/.test(p);
  const implementation = changed.some(isImplementation);
  const updatedHandoff = changed.includes('docs/ACTIVE_TASK.md') ||
    changed.includes('docs/SESSION_HANDOFF.md');
  assert.ok(!implementation || updatedHandoff,
    'Implementation/workflow changes require same-PR docs/ACTIVE_TASK.md or docs/SESSION_HANDOFF.md update');
}
console.log('PASS: development continuity links, current state, and PR checkpoint rule');

// #1286: effective priority references + pure fictional continuation cases.
// The advisory helper cannot grant any provider or deployment permission.
const autonomyPolicyHeading='2026/12/31 包括承認による自律開発（最優先 #1286）';
assert.ok(policy.includes(autonomyPolicyHeading),'missing latest autonomy policy');
for(const p of ['AGENTS.md','docs/ACTIVE_TASK.md','docs/SPEC_PRIORITY_POLICY.md','docs/DEPLOYMENT_AND_USER_ACTIONS.md','docs/NEW_CHAT_START_PROMPT.md','docs/CHATGPT_PROJECT_INSTRUCTIONS.md']){
  assert.ok(file(p).includes('#1286')&&file(p).includes('DEVELOPMENT_CONTINUITY_POLICY.md#autonomy-20261231'),p+' must reference current autonomy policy');
}
assert.ok(exists('docs/AUTONOMY_GATE_INVENTORY_20261231.md'),'missing classified gate inventory');
require('./check-development-autonomy.cjs');
