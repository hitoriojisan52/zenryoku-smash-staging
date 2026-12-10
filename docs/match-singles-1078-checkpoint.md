# #1078 GEN1 checkpoint (2026-12-10)
Base: 1eb55eec3ec81dba495e5da1974c789a753379cb
Branch: feat/1078-singles-mixed-match
Approved issue: #1078. Native engine candidate only; no runtime/route/UI/GAS integration or deployment, no shared config changes.
Offline actual source evaluation in JS isolate: 900 rounds (10 scenarios x 3 seeds x 30), 120 legacy/fallback parity rounds against base. Configuration conflict, atomic fixed-group removal, undo, regeneration checks passed.
Results (max final gap excludes infeasible doubles pool; max rest observed for feasible players; utilization rounded):
[
  {
    "n": 2,
    "k": 2,
    "c": 1,
    "maxGap": 0,
    "maxRest": 0,
    "utilization": 100
  },
  {
    "n": 3,
    "k": 3,
    "c": 1,
    "maxGap": 0,
    "maxRest": 1,
    "utilization": 100
  },
  {
    "n": 6,
    "k": 2,
    "c": 2,
    "maxGap": 0,
    "maxRest": 0,
    "utilization": 100
  },
  {
    "n": 7,
    "k": 3,
    "c": 2,
    "maxGap": 0,
    "maxRest": 1,
    "utilization": 83
  },
  {
    "n": 10,
    "k": 2,
    "c": 2,
    "maxGap": 0,
    "maxRest": 1,
    "utilization": 75
  },
  {
    "n": 20,
    "k": 6,
    "c": 3,
    "maxGap": 0,
    "maxRest": 4,
    "utilization": 87
  },
  {
    "n": 40,
    "k": 8,
    "c": 4,
    "maxGap": 0,
    "maxRest": 3,
    "utilization": 100
  },
  {
    "n": 50,
    "k": 17,
    "c": 4,
    "maxGap": 1,
    "maxRest": 6,
    "utilization": 99
  },
  {
    "n": 50,
    "k": 2,
    "c": 4,
    "maxGap": 1,
    "maxRest": 5,
    "utilization": 83
  },
  {
    "n": 10,
    "k": 9,
    "c": 3,
    "maxGap": 0,
    "maxRest": 1,
    "utilization": 100
  }
]
The saved test is not yet run in Node/CI. Existing GAS/native parity tests require deliberate integration, not weakened assertions. Further checks: fixed trios/excluded/late/odd/1 fallback/2-3 creation; max gap bound, fairness vs capacity tradeoff, latency, JSON/API and display, undo/version/route authorization. No independent reviewer or Drive backup yet. Do not merge or deploy this initial candidate. Next: inspect native route, front-end, generated assets and GAS parity, implement and test together; independent review and Drive backup before merge. Main/production untouched.
