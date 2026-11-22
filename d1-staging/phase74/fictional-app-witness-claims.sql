-- Phase74 APP-SIDE synthetic only. Never run on real Cloudflare D1.
-- p74 enrollment is only valid before the FIRST p72/p73 review.
-- An anchor attempt is durable BEFORE touching independent fake WORM.
CREATE TABLE p74_enrollment (
 receipt_op_id TEXT PRIMARY KEY NOT NULL REFERENCES p70_upload(op_id),
 genesis_mac TEXT NOT NULL CHECK(length(genesis_mac)=64),
 enrolled_at INTEGER NOT NULL DEFAULT 1000
);
CREATE TRIGGER p74_enrollment_only_before_reviews BEFORE INSERT ON p74_enrollment
WHEN EXISTS(SELECT 1 FROM p72_admin_review_event
            WHERE receipt_op_id=NEW.receipt_op_id)
  OR EXISTS(SELECT 1 FROM p73_review_head
            WHERE receipt_op_id=NEW.receipt_op_id)
BEGIN SELECT RAISE(ABORT,'phase74_cannot_backdate_old_review_chain'); END;
CREATE TRIGGER p74_enrollment_no_update BEFORE UPDATE ON p74_enrollment
BEGIN SELECT RAISE(ABORT,'phase74_enrollment_immutable'); END;
CREATE TRIGGER p74_enrollment_no_delete BEFORE DELETE ON p74_enrollment
BEGIN SELECT RAISE(ABORT,'phase74_enrollment_immutable'); END;

CREATE TABLE p74_witness_attempt(
 receipt_op_id TEXT NOT NULL REFERENCES p74_enrollment(receipt_op_id),
 seq INTEGER NOT NULL CHECK(seq>0),
 link_mac TEXT NOT NULL CHECK(length(link_mac)=64),
 actor_member_id TEXT NOT NULL REFERENCES members(member_id),
 attempted_at INTEGER NOT NULL DEFAULT 1000,
 PRIMARY KEY(receipt_op_id,seq),
 FOREIGN KEY(receipt_op_id,seq) REFERENCES p73_review_link(receipt_op_id,seq)
);
CREATE TRIGGER p74_attempt_valid_link BEFORE INSERT ON p74_witness_attempt
WHEN NOT EXISTS(
 SELECT 1 FROM p73_review_link l
 JOIN members m ON m.member_id=NEW.actor_member_id
 JOIN p51_authority_fence f ON f.member_id=m.member_id
 WHERE l.receipt_op_id=NEW.receipt_op_id AND l.seq=NEW.seq
 AND l.link_mac=NEW.link_mac
 AND m.active=1 AND m.is_admin=1 AND f.status='active'
 AND f.p61_revocation_source='none'
)
BEGIN SELECT RAISE(ABORT,'phase74_witness_claim_denied'); END;
CREATE TRIGGER p74_attempt_no_update BEFORE UPDATE ON p74_witness_attempt
BEGIN SELECT RAISE(ABORT,'phase74_witness_attempt_immutable'); END;
CREATE TRIGGER p74_attempt_no_delete BEFORE DELETE ON p74_witness_attempt
BEGIN SELECT RAISE(ABORT,'phase74_witness_attempt_immutable'); END;
