-- Phase124 NEW isolated Cloudflare native D1 only, NEVER a business migration.
-- Only fresh run-ID D1; synthetic values, zero real persons or balances.
CREATE TABLE p124_state (
  id INTEGER PRIMARY KEY CHECK(id=1),
  version INTEGER NOT NULL CHECK(version BETWEEN 0 AND 1)
);
INSERT INTO p124_state(id,version) VALUES(1,0);
CREATE TABLE p124_guard (
  op TEXT PRIMARY KEY NOT NULL CHECK(op='SYN-P124-NATIVE-CAS-ONE'),
  changed INTEGER NOT NULL CHECK(changed=1)
);
CREATE TABLE p124_audit (
  op TEXT PRIMARY KEY NOT NULL CHECK(op='SYN-P124-NATIVE-CAS-ONE'),
  version INTEGER NOT NULL CHECK(version=1)
);
