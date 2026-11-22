-- Phase73 candidate only: new-app synthetic SQLite chain. NEVER deploy to real D1.
-- The HMAC key used by the Python fixture is PUBLIC TEST MATERIAL, not a secret.
-- Original p72_admin_review_event rows remain immutable and untouched.
CREATE TABLE p73_review_head (
 receipt_op_id TEXT PRIMARY KEY NOT NULL REFERENCES p70_upload(op_id),
 last_seq INTEGER NOT NULL CHECK(last_seq>=0),
 genesis_mac TEXT NOT NULL CHECK(length(genesis_mac)=64),
 last_mac TEXT NOT NULL CHECK(length(last_mac)=64),
 CHECK(last_seq>0 OR last_mac=genesis_mac)
);
CREATE TRIGGER p73_head_no_delete BEFORE DELETE ON p73_review_head
BEGIN SELECT RAISE(ABORT,'phase73_head_immutable_delete'); END;

CREATE TABLE p73_review_link (
 receipt_op_id TEXT NOT NULL REFERENCES p73_review_head(receipt_op_id),
 seq INTEGER NOT NULL CHECK(seq>0),
 review_op_id TEXT NOT NULL UNIQUE REFERENCES p72_admin_review_event(review_op_id),
 event_rowid INTEGER NOT NULL CHECK(event_rowid>0),
 review_event_sha256 TEXT NOT NULL CHECK(length(review_event_sha256)=64),
 previous_mac TEXT NOT NULL CHECK(length(previous_mac)=64),
 link_mac TEXT NOT NULL CHECK(length(link_mac)=64),
 PRIMARY KEY(receipt_op_id,seq)
);
CREATE TRIGGER p73_link_no_update BEFORE UPDATE ON p73_review_link
BEGIN SELECT RAISE(ABORT,'phase73_link_immutable_update'); END;
CREATE TRIGGER p73_link_no_delete BEFORE DELETE ON p73_review_link
BEGIN SELECT RAISE(ABORT,'phase73_link_immutable_delete'); END;
CREATE TRIGGER p73_link_insert_cas BEFORE INSERT ON p73_review_link
WHEN NOT EXISTS(
 SELECT 1 FROM p73_review_head h
 JOIN p72_admin_review_event e ON e.review_op_id=NEW.review_op_id
 WHERE h.receipt_op_id=NEW.receipt_op_id
 AND h.last_seq=NEW.seq-1 AND h.last_mac=NEW.previous_mac
 AND e.receipt_op_id=NEW.receipt_op_id
 AND e.event_sha256=NEW.review_event_sha256
 AND e.rowid=NEW.event_rowid
)
BEGIN SELECT RAISE(ABORT,'phase73_invalid_chain_append'); END;
CREATE TRIGGER p73_head_forward_cas BEFORE UPDATE ON p73_review_head
WHEN NOT (
 NEW.receipt_op_id=OLD.receipt_op_id
 AND NEW.genesis_mac=OLD.genesis_mac
 AND NEW.last_seq=OLD.last_seq+1
 AND EXISTS(
  SELECT 1 FROM p73_review_link l
  WHERE l.receipt_op_id=OLD.receipt_op_id AND l.seq=NEW.last_seq
   AND l.previous_mac=OLD.last_mac AND l.link_mac=NEW.last_mac
 )
)
BEGIN SELECT RAISE(ABORT,'phase73_head_cas_failed'); END;
