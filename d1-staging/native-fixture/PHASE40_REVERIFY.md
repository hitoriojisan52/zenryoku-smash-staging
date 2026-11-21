# Phase40 native Worker/D1 binding re-verification checkpoint

2026-11-22 / Issue #219.

This file is a deliberate, auditable trigger for the EXISTING isolated
`.github/workflows/d1-phase15-native-fixture-worker.yml` after Phase40's
disposable backup/restore DB was successfully removed.

- The original `zenryoku-smash-staging-d1` remains read-only with zero business rows.
- Exactly one other source D1 is allowed: `zenryoku-smash-d1-atomic-fixture-stage`,
  populated by invented fixtures in the older Phase14 run.
- Existing isolated native fixture Worker name:
  `zenryoku-smash-d1-atomic-fixture-worker-stage`; must never target
  `zenryoku-smash-staging-api` or the original D1.
- Invoke the previously authorized real native binding tests: D1Database.batch
  rollback+commit, idempotency, Phase16 CAS/concurrent requests, Phase17/19/20
  synthetic tests, followed by the original D1/fixture read-only postcheck.
- Remote job has its own opt-in environment gate. A skipped or failing remote
  job is NOT a success or permission to change settings or write to production.
- No Sheets/Form source, real LINE user, live funds, actual business migration,
  initial-admin setup, existing 47 route cutover, or production changes.

The isolated Phase40 REST export/restore successful run is
https://github.com/hitoriojisan52/zenryoku-smash-staging/actions/runs/44944021980 .
Run and record NEW native-Worker real result separately.
