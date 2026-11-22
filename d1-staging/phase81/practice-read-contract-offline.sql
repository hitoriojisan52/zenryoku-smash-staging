-- Phase81 OFFLINE ONLY. Candidate SELECT text, NOT a D1 migration, Worker
-- route, authorization grant, public API, real Google export or deployment.
-- Current 47 application routes remain GAS_ONLY. The caller must first perform
-- genuinely server-verified identity/member/fence checks in a future approved API.

-- @query schedule.list
SELECT practice_id,practice_date,place,start_time,end_time,hours,
       enabled,remark,version
FROM practices
WHERE practice_date >= ?
ORDER BY practice_date ASC,start_time ASC;

-- @query attendance.mine
SELECT practice_id,practice_date,place,start_time,end_time,hours,enabled
FROM practices
WHERE enabled = 1 AND practice_date >= ?
ORDER BY practice_date ASC,start_time ASC;

-- @query visitor.practices
SELECT practice_id,practice_date,place,start_time,end_time,hours,enabled
FROM practices
WHERE enabled = 1 AND practice_date >= ?
ORDER BY practice_date ASC,start_time ASC;

-- @query participant.list
SELECT practice_id,practice_date,place,start_time,end_time,hours,enabled
FROM practices
WHERE enabled = 1
ORDER BY practice_date ASC;

-- Deliberately NO visitor.mine SELECT: current GAS returns enabled practices
-- in original Sheet physical row order, which the candidate D1 schema DOES NOT
-- preserve. This ordering must be resolved separately; no fake parity claim.

-- @query duplicate-date-risk
SELECT practice_date,COUNT(*) AS same_date_rows
FROM practices
GROUP BY practice_date
HAVING COUNT(*) > 1
ORDER BY practice_date ASC;
