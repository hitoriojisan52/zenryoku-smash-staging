-- Phase82: NEVER EXECUTE ON REAL D1. Candidate SELECTs are isolated
-- offline-only hypotheses for current visitor UI. NO migration/route/deploy.
-- Existing 47 business routes remain GAS_ONLY.
-- UI sorts/deduplicates its own dropdown; this explicitly ordered API result
-- is not claimed to be byte/order identical to legacy visitor.mine response.

-- @query visible-practice-candidates
SELECT practice_id,practice_date,place,start_time,end_time
FROM practices
WHERE enabled=1
ORDER BY practice_date ASC,start_time ASC,practice_id ASC;

-- @query own-visitor-requests
-- Identity must originate from independent real server verification in a
-- later separately approved handler. Do not trust caller supplied member_id.
SELECT request_id,practice_id,participant_id,name,name_kana,memo,
       requested_by_member_id,status,version,requested_at_raw,
       reviewed_at_raw,reviewed_by_member_id
FROM visitor_requests
WHERE requested_by_member_id = ? AND status <> 'withdrawn'
ORDER BY requested_at_raw DESC,request_id DESC;

-- @query orphan-visitor-references
SELECT v.request_id,v.practice_id
FROM visitor_requests AS v
LEFT JOIN practices AS p ON p.practice_id=v.practice_id
WHERE p.practice_id IS NULL
ORDER BY v.request_id ASC;

-- @query conflicting-practice-date
SELECT practice_date,COUNT(*) AS same_date_rows
FROM practices
GROUP BY practice_date
HAVING COUNT(*)>1
ORDER BY practice_date ASC;
