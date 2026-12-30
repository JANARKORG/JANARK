-- CreateTable
CREATE TABLE "Community" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "publicId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "purpose" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "scope" TEXT NOT NULL,
    "provenance" TEXT NOT NULL DEFAULT 'janark',
    "visibility" TEXT NOT NULL DEFAULT 'public',
    "membership" TEXT NOT NULL,
    "posting" TEXT NOT NULL DEFAULT 'disabled',
    "state" TEXT NOT NULL DEFAULT 'draft',
    "revision" INTEGER NOT NULL DEFAULT 1,
    "coverageUntil" DATETIME,
    "approvedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CHECK (purpose IN ('geographic', 'interest', 'resident-association', 'institution-campus', 'initiative')),
    CHECK (category IN ('public-services', 'transport', 'environment', 'health', 'education', 'accessibility', 'housing', 'other')),
    CHECK (scope IN ('national', 'state', 'district', 'block', 'town', 'city', 'ward', 'village', 'locality', 'residential', 'none')),
    CHECK (visibility = 'public' AND posting = 'disabled'),
    CHECK (membership IN ('open','approval')),
    CHECK (provenance IN ('janark','citizen','verified-organisation')),
    CHECK (state IN ('draft','pending','changes-requested','active','restricted','suspended','archived','rejected')),
    CHECK (state <> 'active' OR (approvedAt IS NOT NULL AND coverageUntil IS NOT NULL))
);

-- CreateTable
CREATE TABLE "CommunitySlug" (
    "slug" TEXT NOT NULL PRIMARY KEY,
    "communityId" TEXT NOT NULL,
    "current" BOOLEAN NOT NULL DEFAULT true,
    CHECK (length(slug) BETWEEN 2 AND 64 AND slug NOT GLOB '*[^a-z0-9-]*'
      AND slug NOT LIKE '-%' AND slug NOT LIKE '%-' AND slug NOT LIKE '%--%'
      AND slug NOT IN ('mine','request','manage','events','resources','about','requests','moderation','settings','history','by-slug','drafts','me','appeals')),
    CHECK (current IN (0,1)),
    CONSTRAINT "CommunitySlug_communityId_fkey" FOREIGN KEY ("communityId") REFERENCES "Community" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "CivicPlace" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "source" TEXT NOT NULL,
    "sourceId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "level" TEXT NOT NULL,
    "parentId" TEXT,
    CONSTRAINT "CivicPlace_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "CivicPlace" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "CivicPlaceAlias" (
    "placeId" TEXT NOT NULL,
    "language" TEXT NOT NULL,
    "alias" TEXT NOT NULL,

    PRIMARY KEY ("placeId", "language", "alias"),
    CONSTRAINT "CivicPlaceAlias_placeId_fkey" FOREIGN KEY ("placeId") REFERENCES "CivicPlace" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "CommunityLocation" (
    "communityId" TEXT NOT NULL,
    "placeId" TEXT NOT NULL,
    "justification" TEXT,

    PRIMARY KEY ("communityId", "placeId"),
    CONSTRAINT "CommunityLocation_communityId_fkey" FOREIGN KEY ("communityId") REFERENCES "Community" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "CommunityLocation_placeId_fkey" FOREIGN KEY ("placeId") REFERENCES "CivicPlace" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "CommunityRule" (
    "communityId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "body" TEXT NOT NULL,
    "publishedAt" DATETIME NOT NULL,

    PRIMARY KEY ("communityId", "version"),
    CONSTRAINT "CommunityRule_communityId_fkey" FOREIGN KEY ("communityId") REFERENCES "Community" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "CommunityAudit" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "communityId" TEXT NOT NULL,
    "revision" INTEGER NOT NULL,
    "actorRef" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "policyVersion" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "CommunityAudit_communityId_fkey" FOREIGN KEY ("communityId") REFERENCES "Community" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "Community_publicId_key" ON "Community"("publicId");

-- CreateIndex
CREATE INDEX "Community_state_visibility_name_publicId_idx" ON "Community"("state", "visibility", "name", "publicId");

-- CreateIndex
CREATE INDEX "Community_state_visibility_createdAt_publicId_idx" ON "Community"("state", "visibility", "createdAt", "publicId");

-- CreateIndex
CREATE INDEX "CommunitySlug_communityId_idx" ON "CommunitySlug"("communityId");

-- CreateIndex
CREATE INDEX "CivicPlace_parentId_idx" ON "CivicPlace"("parentId");

-- CreateIndex
CREATE UNIQUE INDEX "CivicPlace_source_sourceId_key" ON "CivicPlace"("source", "sourceId");

-- CreateIndex
CREATE INDEX "CommunityLocation_placeId_idx" ON "CommunityLocation"("placeId");

-- CreateIndex
CREATE UNIQUE INDEX "CommunityAudit_communityId_revision_key" ON "CommunityAudit"("communityId", "revision");

CREATE UNIQUE INDEX Community_one_current ON CommunitySlug(communityId) WHERE current = 1;
CREATE TRIGGER CommunitySlug_preserve BEFORE UPDATE OF slug, communityId ON CommunitySlug
BEGIN SELECT RAISE(ABORT, 'Retire aliases in place'); END;
CREATE TRIGGER CommunitySlug_keep BEFORE DELETE ON CommunitySlug
BEGIN SELECT RAISE(ABORT, 'Preserve public links'); END;
CREATE TRIGGER CommunityRule_immutable BEFORE UPDATE ON CommunityRule
BEGIN SELECT RAISE(ABORT, 'Publish a new rule version'); END;
CREATE TRIGGER CommunityRule_keep BEFORE DELETE ON CommunityRule
BEGIN SELECT RAISE(ABORT, 'Preserve rule history'); END;
CREATE TRIGGER CommunityAudit_immutable BEFORE UPDATE ON CommunityAudit
BEGIN SELECT RAISE(ABORT, 'Append a decision'); END;
CREATE TRIGGER CommunityAudit_keep BEFORE DELETE ON CommunityAudit
BEGIN SELECT RAISE(ABORT, 'Preserve audit history'); END;

CREATE TABLE CommunityMembership (
  communityId TEXT NOT NULL REFERENCES Community(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  accountId TEXT NOT NULL REFERENCES PhoneIdentity(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  ruleVersion INTEGER NOT NULL,
  owner BOOLEAN NOT NULL DEFAULT false CHECK(owner IN (0,1)),
  moderator BOOLEAN NOT NULL DEFAULT false CHECK(moderator IN (0,1)),
  joinedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (communityId, accountId)
);
CREATE INDEX CommunityMembership_accountId_idx ON CommunityMembership(accountId);
CREATE TRIGGER CommunityMembership_final_delete BEFORE DELETE ON CommunityMembership
WHEN OLD.owner=1 AND EXISTS (SELECT 1 FROM Community WHERE id=OLD.communityId AND state!='archived')
 AND NOT EXISTS (SELECT 1 FROM CommunityMembership WHERE communityId=OLD.communityId AND owner=1 AND accountId<>OLD.accountId)
BEGIN SELECT RAISE(ABORT,'FINAL_OWNER'); END;
CREATE TRIGGER CommunityMembership_final_update BEFORE UPDATE OF owner,accountId,communityId ON CommunityMembership
WHEN OLD.owner=1 AND (NEW.owner=0 OR NEW.communityId<>OLD.communityId OR NEW.accountId<>OLD.accountId)
 AND NOT EXISTS (SELECT 1 FROM CommunityMembership WHERE communityId=OLD.communityId AND owner=1 AND accountId<>OLD.accountId)
BEGIN SELECT RAISE(ABORT,'FINAL_OWNER'); END;

CREATE TABLE CommunityJoinRequest (
  id TEXT NOT NULL PRIMARY KEY,
  communityId TEXT NOT NULL REFERENCES Community(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  accountId TEXT NOT NULL REFERENCES PhoneIdentity(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  ruleVersion INTEGER NOT NULL,
  state TEXT NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','approved','rejected','cancelled')),
  reason TEXT,
  createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX CommunityJoinRequest_communityId_state_idx ON CommunityJoinRequest(communityId,state);
CREATE INDEX CommunityJoinRequest_accountId_createdAt_idx ON CommunityJoinRequest(accountId,createdAt);
CREATE UNIQUE INDEX CommunityJoinRequest_pending ON CommunityJoinRequest(communityId,accountId) WHERE state='pending';

CREATE TABLE CommunityFollow (
  communityId TEXT NOT NULL REFERENCES Community(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  accountId TEXT NOT NULL REFERENCES PhoneIdentity(id) ON DELETE CASCADE ON UPDATE CASCADE,
  PRIMARY KEY (communityId, accountId)
);
CREATE INDEX CommunityFollow_accountId_idx ON CommunityFollow(accountId);
