-- Fifth isolated SQLITE fixture. Never apply to any real D1.
CREATE TABLE p77_key_epoch (
 epoch INTEGER PRIMARY KEY CHECK(epoch>0),
 key_state TEXT NOT NULL CHECK(key_state IN ('active','retired')),
 starts_at INTEGER NOT NULL,
 retired_at INTEGER,
 compromised INTEGER NOT NULL CHECK(compromised IN (0,1))
);
CREATE TABLE p77_anchor_event (
 receipt_scope TEXT NOT NULL,
 seq INTEGER NOT NULL CHECK(seq>0),
 worm_mac TEXT NOT NULL CHECK(length(worm_mac)=64),
 key_epoch INTEGER NOT NULL REFERENCES p77_key_epoch(epoch),
 observed_at INTEGER NOT NULL,
 previous_link TEXT NOT NULL,
 link TEXT NOT NULL CHECK(length(link)=64),
 PRIMARY KEY(receipt_scope,seq)
);
CREATE TRIGGER p77_no_update BEFORE UPDATE ON p77_anchor_event
BEGIN SELECT RAISE(ABORT,'fake_anchor_immutable'); END;
CREATE TRIGGER p77_no_delete BEFORE DELETE ON p77_anchor_event
BEGIN SELECT RAISE(ABORT,'fake_anchor_immutable'); END;
