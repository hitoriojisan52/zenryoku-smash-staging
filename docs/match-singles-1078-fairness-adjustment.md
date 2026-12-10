# GEN1 fairness adjustment
Initial strict gap=0 preference caused idle courts despite fair rotation being possible. Adjusted ranking: a temporary 0–1 play count difference is acceptable, then maximize participating people; larger gaps take priority over throughput. This preserves strict species eligibility, existing legacy generator and no additional IO. Offline actual source rerun, 900 rounds across 10 cases, 3 seeds and 30 rounds each; additionally 30 fixed group rounds and one fallback/exclusion check. No UI/API/GAS integration or independent evaluation yet.
```json
[
  {
    "n": 2,
    "k": 2,
    "c": 1,
    "maxGap": 0,
    "maxGapDuring": 0,
    "maxRest": 0,
    "utilization": 100
  },
  {
    "n": 3,
    "k": 3,
    "c": 1,
    "maxGap": 0,
    "maxGapDuring": 1,
    "maxRest": 1,
    "utilization": 100
  },
  {
    "n": 6,
    "k": 2,
    "c": 2,
    "maxGap": 0,
    "maxGapDuring": 0,
    "maxRest": 0,
    "utilization": 100
  },
  {
    "n": 7,
    "k": 3,
    "c": 2,
    "maxGap": 1,
    "maxGapDuring": 1,
    "maxRest": 1,
    "utilization": 85
  },
  {
    "n": 10,
    "k": 2,
    "c": 2,
    "maxGap": 0,
    "maxGapDuring": 1,
    "maxRest": 1,
    "utilization": 100
  },
  {
    "n": 20,
    "k": 6,
    "c": 3,
    "maxGap": 1,
    "maxGapDuring": 1,
    "maxRest": 3,
    "utilization": 100
  },
  {
    "n": 40,
    "k": 8,
    "c": 4,
    "maxGap": 0,
    "maxGapDuring": 1,
    "maxRest": 3,
    "utilization": 100
  },
  {
    "n": 50,
    "k": 17,
    "c": 4,
    "maxGap": 1,
    "maxGapDuring": 1,
    "maxRest": 6,
    "utilization": 99
  },
  {
    "n": 50,
    "k": 2,
    "c": 4,
    "maxGap": 1,
    "maxGapDuring": 1,
    "maxRest": 4,
    "utilization": 100
  },
  {
    "n": 10,
    "k": 9,
    "c": 3,
    "maxGap": 0,
    "maxGapDuring": 1,
    "maxRest": 1,
    "utilization": 100
  }
]
```
Important: cases with structurally impossible doubles pool exclude that pool only from feasible-participant fairness metrics, but warning remains required in UI. Test full mixed/legacy parity, timing, fixed groups with roster removal, and all integration surfaces before any merge. 
