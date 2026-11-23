-- Phase108 SINGLE SQL STATEMENT for an isolated SQLite fixture only.
-- Named binds are supplied by a server that already validated actual
-- Host/Origin, LINE OIDC, Cookie/CSRF and current subject permissions.
-- Read result is INTERNAL, not the browser response. Never expose hashes.
-- Applying this to real D1 or interpreting a SELECT as a write grant is NO-GO.
WITH permitted AS (
 SELECT
   st.state, st.generation, st.revision,
   se.session_hash AS bound_session_hash,
   g.subject_hash AS owner_subject_hash,
   g.actor_key AS owner_actor_key,
   g.role_epoch AS authority_epoch,
   w.history_complete,
   w.setup_revision
 FROM p108_setup AS st
 JOIN p108_sessions AS se
   ON se.session_hash=:session_hash
  AND se.browser_hash=:browser_hash
  AND se.csrf_hash=:csrf_hash
  AND se.expires_at>:now
  AND se.revoked_at IS NULL
 JOIN p108_grants AS g
   ON g.subject_hash=se.subject_hash
  AND g.actor_key=se.actor_key
  AND g.active=1
  AND g.role=CASE WHEN st.generation=0 THEN 'bootstrap' ELSE 'admin' END
 JOIN p108_registry_witness AS w
   ON w.owner_subject_hash=g.subject_hash
  AND w.owner_actor_key=g.actor_key
  AND w.authority_epoch=g.role_epoch
  AND w.setup_revision=st.revision
 WHERE st.singleton=1
)
SELECT
  p.state,p.generation,p.revision,p.bound_session_hash,
  p.owner_actor_key,p.authority_epoch,p.history_complete,
  op.operation_id,op.operation,op.expected_generation,op.result
FROM permitted AS p
LEFT JOIN p108_setup_operations AS op
  ON op.owner_subject_hash=p.owner_subject_hash
 AND op.owner_actor_key=p.owner_actor_key
ORDER BY op.expected_generation,op.operation_id;
