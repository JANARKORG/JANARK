CREATE TABLE ParticipationDraft (
 id TEXT PRIMARY KEY NOT NULL, kind TEXT NOT NULL CHECK(kind IN ('communities','events')),
 actor TEXT NOT NULL REFERENCES PhoneIdentity(id), data TEXT NOT NULL,
 state TEXT NOT NULL CHECK(state IN ('draft','pending','changes','rejected','approved')),
 version INTEGER NOT NULL DEFAULT 1, reason TEXT, reviewer TEXT, updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX Draft_queue ON ParticipationDraft(kind,state,actor);
CREATE TABLE EventCommunity (
 eventId TEXT NOT NULL REFERENCES CivicEvent(id), communityId TEXT NOT NULL REFERENCES Community(id),
 state TEXT NOT NULL CHECK(state IN ('pending','approved','removed')), PRIMARY KEY(eventId,communityId)
);
CREATE TABLE ParticipationEntry (
 id TEXT PRIMARY KEY NOT NULL, scope TEXT NOT NULL, kind TEXT NOT NULL,
 author TEXT NOT NULL REFERENCES PhoneIdentity(id), body TEXT NOT NULL, url TEXT,
 state TEXT NOT NULL DEFAULT 'visible', createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX Entry_scope ON ParticipationEntry(scope,state,createdAt);
CREATE UNIQUE INDEX Entry_record ON ParticipationEntry(scope,kind,url) WHERE kind='record' AND state='visible';
CREATE TABLE EventPreference (
 eventId TEXT NOT NULL REFERENCES CivicEvent(id), accountId TEXT NOT NULL REFERENCES PhoneIdentity(id),
 kind TEXT NOT NULL CHECK(kind IN ('saved','interested')), PRIMARY KEY(eventId,accountId,kind)
);
CREATE TABLE RegistrationDecision (
 id TEXT PRIMARY KEY NOT NULL, eventId TEXT NOT NULL REFERENCES CivicEvent(id),
 accountId TEXT NOT NULL REFERENCES PhoneIdentity(id), version INTEGER NOT NULL,
 UNIQUE(eventId,accountId)
);
CREATE TABLE ParticipationHistory (
 id INTEGER PRIMARY KEY, scope TEXT NOT NULL, action TEXT NOT NULL, actor TEXT NOT NULL,
 reason TEXT, createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE ParticipationCase (
 id TEXT PRIMARY KEY NOT NULL, scope TEXT NOT NULL, flagId TEXT NOT NULL REFERENCES ContentFlag(id),
 applicant TEXT NOT NULL, state TEXT NOT NULL, reviewer TEXT, reason TEXT
);
CREATE TABLE ParticipationCommand (
 actor TEXT NOT NULL, requestKey TEXT NOT NULL, fingerprint TEXT NOT NULL, result TEXT NOT NULL,
 createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY(actor,requestKey)
);
ALTER TABLE CivicEvent ADD COLUMN approvalRequired BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE CivicEvent ADD COLUMN externalSource TEXT;
ALTER TABLE CivicEvent ADD COLUMN advisory TEXT;
ALTER TABLE CivicEvent ADD COLUMN claimStatus TEXT NOT NULL DEFAULT 'unknown';
ALTER TABLE EventRegistration ADD COLUMN holdUntil DATETIME;
CREATE TRIGGER EventChangeHold AFTER UPDATE OF approvedVersion ON CivicEvent
WHEN OLD.approvedVersion IS NOT NULL AND OLD.approvedVersion IS NOT NEW.approvedVersion
BEGIN
 UPDATE EventRegistration SET holdUntil=datetime('now','+24 hours') WHERE eventId=NEW.id;
 DELETE FROM RegistrationDecision WHERE eventId=NEW.id;
END;
CREATE TRIGGER EventCancelPrivate AFTER UPDATE OF schedule ON CivicEvent WHEN NEW.schedule IN ('cancelled','completed')
BEGIN
 DELETE FROM RegistrationDecision WHERE eventId=NEW.id;
 DELETE FROM EventPreference WHERE eventId=NEW.id;
END;
