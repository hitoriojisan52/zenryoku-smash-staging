-- Candidate: personal card display preferences only. No ticket/quantity effects.
CREATE TABLE app_smash_card_marks (
 member_id TEXT NOT NULL,
 card_id TEXT NOT NULL,
 favorite INTEGER NOT NULL CHECK(favorite IN (0,1)),
 acknowledged INTEGER NOT NULL CHECK(acknowledged IN (0,1)),
 version INTEGER NOT NULL CHECK(typeof(version)='integer' AND version>=1),
 PRIMARY KEY(member_id,card_id),
 FOREIGN KEY(member_id,card_id) REFERENCES app_smash_inventory(member_id,card_id)
);
