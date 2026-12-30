-- CreateTable
CREATE TABLE "CivicEvent" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "publicId" TEXT NOT NULL,
    "organiserId" TEXT NOT NULL,
    "schedule" TEXT NOT NULL DEFAULT 'scheduled',
    "enforcement" TEXT NOT NULL DEFAULT 'restricted',
    "sensitive" BOOLEAN NOT NULL DEFAULT true,
    "approvedVersion" INTEGER,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CHECK (schedule IN ('scheduled','postponed','cancelled','completed')),
    CHECK (enforcement IN ('visible','restricted','suspended','archived')),
    CHECK (sensitive IN (0,1)),
    CHECK (enforcement <> 'visible' OR approvedVersion IS NOT NULL),
    FOREIGN KEY (organiserId) REFERENCES PhoneIdentity(id) ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "EventRevision" (
    "eventId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "review" TEXT NOT NULL DEFAULT 'draft',
    "title" TEXT NOT NULL,
    "format" TEXT NOT NULL,
    "purpose" TEXT NOT NULL,
    "demands" TEXT,
    "authorities" TEXT,
    "organiserLabel" TEXT NOT NULL,
    "provenance" TEXT NOT NULL,
    "startsAt" DATETIME NOT NULL,
    "endsAt" DATETIME NOT NULL,
    "timeZone" TEXT NOT NULL,
    "publicArea" TEXT,
    "publicUrl" TEXT,
    "capacity" INTEGER,
    "registration" BOOLEAN NOT NULL DEFAULT false,
    "guidelines" TEXT NOT NULL,
    "accessibility" TEXT NOT NULL,
    "safety" TEXT NOT NULL,

    CHECK (version > 0 AND format IN ('demonstration', 'sit-in', 'march', 'vigil', 'strike', 'movement', 'accountability', 'rights', 'consultation', 'local-assembly', 'community-meeting', 'environment', 'volunteer', 'health', 'education', 'development', 'heritage')),
    CHECK (review IN ('draft','pending','changes-requested','approved','rejected')),
    CHECK (julianday(startsAt) IS NOT NULL AND julianday(endsAt) > julianday(startsAt) AND julianday(endsAt) IS NOT NULL),
    CHECK (capacity IS NULL OR (typeof(capacity) = 'integer' AND capacity > 0)),
    CHECK (registration IN (0,1)),
    CHECK (length(trim(coalesce(publicArea,''))) > 0 OR coalesce(publicUrl,'') LIKE 'https://_%'),
    PRIMARY KEY ("eventId", "version"),
    CONSTRAINT "EventRevision_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "CivicEvent" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "EventSource" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "eventId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "kind" TEXT NOT NULL,
    "attribution" TEXT NOT NULL,
    "publicUrl" TEXT,
    "claim" TEXT NOT NULL DEFAULT 'unknown',
    "verification" TEXT NOT NULL DEFAULT 'unverified',
    "issuedAt" DATETIME,
    "checkedAt" DATETIME,
    CHECK (kind IN ('permission','notification','advisory','outcome')),
    CHECK (claim IN ('not-applicable', 'unknown', 'submitted', 'acknowledged', 'granted', 'denied', 'withdrawn')),
    CHECK (verification IN ('unverified', 'source-checked', 'disputed', 'expired')),
    CONSTRAINT "EventSource_eventId_version_fkey" FOREIGN KEY ("eventId", "version") REFERENCES "EventRevision" ("eventId", "version") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "EventUpdate" (
    "eventId" TEXT NOT NULL,
    "revision" INTEGER NOT NULL,
    "kind" TEXT NOT NULL,
    "publicSummary" TEXT NOT NULL,
    "effectiveAt" DATETIME NOT NULL,
    "followUpAt" DATETIME,

    PRIMARY KEY ("eventId", "revision"),
    CONSTRAINT "EventUpdate_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "CivicEvent" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "CivicEvent_publicId_key" ON "CivicEvent"("publicId");

-- CreateIndex
CREATE INDEX "CivicEvent_enforcement_schedule_publicId_idx" ON "CivicEvent"("enforcement", "schedule", "publicId");

-- CreateIndex
CREATE INDEX "EventRevision_review_startsAt_eventId_idx" ON "EventRevision"("review", "startsAt", "eventId");

-- CreateIndex
CREATE INDEX "EventSource_eventId_version_idx" ON "EventSource"("eventId", "version");

CREATE TRIGGER CivicEvent_start_private BEFORE INSERT ON CivicEvent
WHEN NEW.approvedVersion IS NOT NULL OR NEW.enforcement = 'visible'
BEGIN SELECT RAISE(ABORT, 'Start with an unpublished event'); END;
CREATE TRIGGER CivicEvent_publication BEFORE UPDATE ON CivicEvent
WHEN NEW.approvedVersion IS NOT NULL AND NOT EXISTS (
  SELECT 1 FROM EventRevision WHERE eventId = NEW.id AND version = NEW.approvedVersion
  AND review = 'approved' AND (NEW.sensitive = 0 OR registration = 0)
)
BEGIN SELECT RAISE(ABORT, 'Ineligible event revision'); END;
CREATE TRIGGER CivicEvent_terminal BEFORE UPDATE OF schedule ON CivicEvent
WHEN OLD.schedule IN ('cancelled','completed') AND OLD.schedule <> NEW.schedule
BEGIN SELECT RAISE(ABORT, 'Terminal schedule'); END;
CREATE TRIGGER EventRevision_immutable BEFORE UPDATE ON EventRevision WHEN OLD.review = 'approved'
BEGIN SELECT RAISE(ABORT, 'Publish a new event revision'); END;
CREATE TRIGGER EventRevision_keep BEFORE DELETE ON EventRevision WHEN OLD.review = 'approved'
BEGIN SELECT RAISE(ABORT, 'Preserve event history'); END;

CREATE TABLE EventRegistration (
  eventId TEXT NOT NULL REFERENCES CivicEvent(id) ON DELETE CASCADE ON UPDATE CASCADE,
  accountId TEXT NOT NULL REFERENCES PhoneIdentity(id) ON DELETE CASCADE ON UPDATE CASCADE,
  confirmedVersion INTEGER NOT NULL,
  PRIMARY KEY (eventId, accountId)
);
CREATE INDEX EventRegistration_accountId_idx ON EventRegistration(accountId);
CREATE TRIGGER CivicEvent_close AFTER UPDATE OF schedule,approvedVersion,sensitive ON CivicEvent
WHEN NEW.schedule IN ('cancelled','completed') OR NEW.sensitive=1

BEGIN DELETE FROM EventRegistration WHERE eventId=NEW.id; END;
