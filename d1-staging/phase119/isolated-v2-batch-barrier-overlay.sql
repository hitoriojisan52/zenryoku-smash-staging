-- SYNTHETIC Phase119 SQLite-only barrier: NEVER apply to Cloudflare D1.
-- No current business schema, production migration, Worker binding or real keys.
-- Every prior DML in the generated plan is paired IMMEDIATELY with a
-- changes() capture. SQL 0-row DML must fail this CHECK and roll back batch.
CREATE TABLE p119_barriers (
  operation_id TEXT NOT NULL,
  step TEXT NOT NULL,
  changed INTEGER NOT NULL CHECK(changed=1),
  PRIMARY KEY (operation_id,step)
);
