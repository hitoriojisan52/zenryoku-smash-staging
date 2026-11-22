-- Phase74 independent THIRD synthetic SQLite DB. Not Google Drive, not real WORM.
-- No genuine WORM durability / KMS / independent access control asserted.
CREATE TABLE p74_worm_anchor (
 receipt_op_id TEXT NOT NULL,
 seq INTEGER NOT NULL CHECK(seq>0),
 link_mac TEXT NOT NULL CHECK(length(link_mac)=64),
 previous_anchor_mac TEXT NOT NULL CHECK(length(previous_anchor_mac)=64),
 anchor_mac TEXT NOT NULL CHECK(length(anchor_mac)=64),
 recorded_at INTEGER NOT NULL DEFAULT 1000,
 PRIMARY KEY(receipt_op_id,seq)
);
CREATE TRIGGER p74_worm_no_update BEFORE UPDATE ON p74_worm_anchor
BEGIN SELECT RAISE(ABORT,'fake_worm_update_forbidden'); END;
CREATE TRIGGER p74_worm_no_delete BEFORE DELETE ON p74_worm_anchor
BEGIN SELECT RAISE(ABORT,'fake_worm_delete_forbidden'); END;
CREATE TRIGGER p74_worm_order_guard BEFORE INSERT ON p74_worm_anchor
WHEN (NEW.seq=1 AND EXISTS(
      SELECT 1 FROM p74_worm_anchor WHERE receipt_op_id=NEW.receipt_op_id))
  OR (NEW.seq>1 AND NOT EXISTS(
      SELECT 1 FROM p74_worm_anchor
      WHERE receipt_op_id=NEW.receipt_op_id AND seq=NEW.seq-1
      AND anchor_mac=NEW.previous_anchor_mac))
  OR EXISTS(
      SELECT 1 FROM p74_worm_anchor
      WHERE receipt_op_id=NEW.receipt_op_id AND seq>=NEW.seq)
BEGIN SELECT RAISE(ABORT,'fake_worm_invalid_monotonic_append'); END;
