-- Snapshot current wording only for future consent. Historical wording is unknown.
BEGIN IMMEDIATE;

ALTER TABLE "PublicDemand" ADD COLUMN "revision" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "PublicDemand" ADD COLUMN "historicalSupportCount" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "PetitionVersion" (
    "demandId" TEXT NOT NULL,
    "revision" INTEGER NOT NULL,
    "snapshot" TEXT,
    "previousReportedCount" INTEGER,
    "recordedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,

    PRIMARY KEY ("demandId", "revision"),
    CONSTRAINT "PetitionVersion_demandId_fkey" FOREIGN KEY ("demandId") REFERENCES "PublicDemand" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);


INSERT INTO "PetitionVersion" ("demandId", "revision", "previousReportedCount")
SELECT id, 0, supportCount FROM PublicDemand
WHERE supportCount > 0 OR EXISTS (SELECT 1 FROM DemandSupport WHERE demandId = PublicDemand.id);

UPDATE PublicDemand SET historicalSupportCount =
  (SELECT count(*) FROM DemandSupport WHERE demandId = PublicDemand.id);
-- Preserve the previously displayed aggregate above, even if it disagreed with the rows.
UPDATE PublicDemand SET supportCount = historicalSupportCount;

INSERT INTO PetitionVersion (demandId, revision, snapshot)
SELECT p.id, 1, json_object(
    'title', p."title",
    'body', p."body",
    'ask', p."ask",
    'target', p."target",
    'targetDetail', p."targetDetail",
    'category', p."category",
    'locationLevel', p."locationLevel",
    'village', p."village",
    'town', p."town",
    'city', p."city",
    'block', p."block",
    'district', p."district",
    'state', p."state",
    'country', p."country",
    'mediaUrl', p."mediaUrl",
    'mediaType', p."mediaType"
  ) FROM PublicDemand p;

CREATE TABLE "new_DemandSupport" (
    "revision" INTEGER NOT NULL,
    "id" TEXT NOT NULL PRIMARY KEY,
    "demandId" TEXT NOT NULL,
    "voterKey" TEXT NOT NULL,
    "fullName" TEXT NOT NULL DEFAULT '',
    "postalCode" TEXT NOT NULL DEFAULT '',
    "phoneHash" TEXT NOT NULL DEFAULT '',
    "phoneHint" TEXT NOT NULL DEFAULT '',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "DemandSupport_demandId_revision_fkey" FOREIGN KEY ("demandId", "revision") REFERENCES "PetitionVersion" ("demandId", "revision") ON DELETE RESTRICT ON UPDATE RESTRICT,
    CONSTRAINT "DemandSupport_demandId_fkey" FOREIGN KEY ("demandId") REFERENCES "PublicDemand" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_DemandSupport" ("revision", "createdAt", "demandId", "fullName", "id", "phoneHash", "phoneHint", "postalCode", "voterKey") SELECT 0, "createdAt", "demandId", "fullName", "id", "phoneHash", "phoneHint", "postalCode", "voterKey" FROM "DemandSupport";
DROP TABLE "DemandSupport";
ALTER TABLE "new_DemandSupport" RENAME TO "DemandSupport";
CREATE INDEX "DemandSupport_demandId_idx" ON "DemandSupport"("demandId");
CREATE INDEX "DemandSupport_postalCode_idx" ON "DemandSupport"("postalCode");
CREATE UNIQUE INDEX "DemandSupport_demandId_voterKey_key" ON "DemandSupport"("demandId", "voterKey");

CREATE TRIGGER petition_initial AFTER INSERT ON PublicDemand
BEGIN
  INSERT INTO PetitionVersion (demandId, revision, snapshot)
  VALUES (NEW.id, NEW.revision, json_object(
    'title', NEW."title",
    'body', NEW."body",
    'ask', NEW."ask",
    'target', NEW."target",
    'targetDetail', NEW."targetDetail",
    'category', NEW."category",
    'locationLevel', NEW."locationLevel",
    'village', NEW."village",
    'town', NEW."town",
    'city', NEW."city",
    'block', NEW."block",
    'district', NEW."district",
    'state', NEW."state",
    'country', NEW."country",
    'mediaUrl', NEW."mediaUrl",
    'mediaType', NEW."mediaType"
  ));
END;

CREATE TRIGGER petition_lock BEFORE UPDATE OF revision, title, body, ask, target, targetDetail, category, locationLevel, village, town, city, block, district, state, country, mediaUrl, mediaType ON PublicDemand
BEGIN
  SELECT RAISE(ABORT, 'Signed petition is locked')
  WHERE OLD.supportCount > 0 OR EXISTS (SELECT 1 FROM DemandSupport WHERE demandId = OLD.id);
  SELECT RAISE(ABORT, 'New petition revision required')
  WHERE NEW.revision <> OLD.revision + 1;
END;

CREATE TRIGGER petition_revision AFTER UPDATE OF revision ON PublicDemand
BEGIN
  INSERT INTO PetitionVersion (demandId, revision, snapshot)
  VALUES (NEW.id, NEW.revision, json_object(
    'title', NEW."title",
    'body', NEW."body",
    'ask', NEW."ask",
    'target', NEW."target",
    'targetDetail', NEW."targetDetail",
    'category', NEW."category",
    'locationLevel', NEW."locationLevel",
    'village', NEW."village",
    'town', NEW."town",
    'city', NEW."city",
    'block', NEW."block",
    'district', NEW."district",
    'state', NEW."state",
    'country', NEW."country",
    'mediaUrl', NEW."mediaUrl",
    'mediaType', NEW."mediaType"
  ));
END;

CREATE TRIGGER petition_version_immutable BEFORE UPDATE ON PetitionVersion
BEGIN
  SELECT RAISE(ABORT, 'Petition versions are immutable');
END;

CREATE TRIGGER petition_version_keep BEFORE DELETE ON PetitionVersion
WHEN EXISTS (SELECT 1 FROM PublicDemand WHERE id = OLD.demandId)
BEGIN
  SELECT RAISE(ABORT, 'Petition history cannot be deleted separately');
END;

CREATE TRIGGER petition_current_only BEFORE INSERT ON DemandSupport
WHEN NEW.revision <= 0 OR NOT EXISTS (
  SELECT 1 FROM PublicDemand p JOIN PetitionVersion v
  ON v.demandId = p.id AND v.revision = p.revision
  WHERE p.id = NEW.demandId AND p.revision = NEW.revision
    AND v.snapshot IS NOT NULL AND p.status IN ('open', 'gathering')
)
BEGIN
  SELECT RAISE(ABORT, 'Petition revision unavailable');
END;

CREATE TRIGGER petition_support_binding BEFORE UPDATE OF demandId, revision, voterKey ON DemandSupport
BEGIN
  SELECT RAISE(ABORT, 'Cannot transfer petition consent');
END;

COMMIT;
