-- Only for the migration-managed schema through 20260924160000.
-- See docs/sqlite-upgrade.md for databases initialized by schema push.
BEGIN IMMEDIATE;

-- AlterTable
ALTER TABLE "Comment" ADD COLUMN "authorAnonId" TEXT;

-- AlterTable
ALTER TABLE "Issue" ADD COLUMN "publicId" TEXT;

-- AlterTable
ALTER TABLE "Proposal" ADD COLUMN "publicId" TEXT;

-- CreateTable
CREATE TABLE "CommunityShare" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "publicId" TEXT,
    "caption" TEXT NOT NULL,
    "mediaUrl" TEXT NOT NULL,
    "mediaType" TEXT,
    "locationLabel" TEXT,
    "city" TEXT,
    "district" TEXT,
    "state" TEXT,
    "country" TEXT DEFAULT 'India',
    "issueSlug" TEXT,
    "petitionId" TEXT,
    "authorLabel" TEXT NOT NULL DEFAULT 'Anonymous citizen',
    "authorAnonId" TEXT,
    "authorHash" TEXT,
    "upvotes" INTEGER NOT NULL DEFAULT 0,
    "downvotes" INTEGER NOT NULL DEFAULT 0,
    "commentCount" INTEGER NOT NULL DEFAULT 0,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "PhoneSettings" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "phoneHash" TEXT NOT NULL,
    "prefsJson" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "AnonFollow" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "followerId" TEXT NOT NULL,
    "followingId" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "EngagementVote" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "targetType" TEXT NOT NULL,
    "targetId" TEXT NOT NULL,
    "voterKey" TEXT NOT NULL,
    "value" INTEGER NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "EngagementComment" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "targetType" TEXT NOT NULL,
    "targetId" TEXT NOT NULL,
    "parentId" TEXT,
    "authorLabel" TEXT NOT NULL,
    "authorAnonId" TEXT,
    "authorHash" TEXT,
    "body" TEXT NOT NULL,
    "mediaUrl" TEXT,
    "mediaType" TEXT,
    "upvotes" INTEGER NOT NULL DEFAULT 0,
    "downvotes" INTEGER NOT NULL DEFAULT 0,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "EngagementComment_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "EngagementComment" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ContentFlag" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "targetType" TEXT NOT NULL,
    "targetId" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "detail" TEXT,
    "reporterKey" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "PublicIdCounter" (
    "day" TEXT NOT NULL PRIMARY KEY,
    "count" INTEGER NOT NULL DEFAULT 0
);

-- CreateTable
CREATE TABLE "VisitSession" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "visitorId" TEXT NOT NULL,
    "ipHash" TEXT,
    "country" TEXT,
    "region" TEXT,
    "city" TEXT,
    "isp" TEXT,
    "userAgent" TEXT,
    "deviceType" TEXT,
    "browserName" TEXT,
    "browserVersion" TEXT,
    "osName" TEXT,
    "entryPage" TEXT,
    "exitPage" TEXT,
    "referrer" TEXT,
    "utmJson" TEXT,
    "trafficSource" TEXT,
    "isReturning" BOOLEAN NOT NULL DEFAULT false,
    "pageViews" INTEGER NOT NULL DEFAULT 0,
    "snapshotJson" TEXT NOT NULL DEFAULT '{}',
    "phoneHash" TEXT,
    "anonId" TEXT,
    "startedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSeenAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "endedAt" DATETIME
);

-- CreateTable
CREATE TABLE "VisitEvent" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "sessionId" TEXT NOT NULL,
    "visitorId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "path" TEXT,
    "dataJson" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "VisitEvent_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "VisitSession" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "VisitorPhoneLink" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "visitorId" TEXT NOT NULL,
    "phoneHash" TEXT NOT NULL,
    "anonId" TEXT,
    "linkedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "MaintainerApplication" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "fullName" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "githubUrl" TEXT NOT NULL,
    "whyJanark" TEXT NOT NULL,
    "detailsJson" TEXT,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "LandingFeedback" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "message" TEXT NOT NULL,
    "email" TEXT,
    "status" TEXT NOT NULL DEFAULT 'new',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Keep existing records and their child rows in place. Unknown attribution stays NULL.
ALTER TABLE "CitizenReport" ADD COLUMN "publicId" TEXT;
ALTER TABLE "CitizenReport" ADD COLUMN "authorAnonId" TEXT;
ALTER TABLE "CitizenReport" ADD COLUMN "mediaUrl" TEXT;
ALTER TABLE "CitizenReport" ADD COLUMN "mediaType" TEXT;
ALTER TABLE "CitizenReport" ADD COLUMN "downvotes" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "CitizenReport" ADD COLUMN "commentCount" INTEGER NOT NULL DEFAULT 0;
CREATE UNIQUE INDEX "CitizenReport_publicId_key" ON "CitizenReport"("publicId");
CREATE INDEX "CitizenReport_authorAnonId_idx" ON "CitizenReport"("authorAnonId");

ALTER TABLE "Meme" ADD COLUMN "publicId" TEXT;
ALTER TABLE "Meme" ADD COLUMN "mediaType" TEXT;
ALTER TABLE "Meme" ADD COLUMN "authorAnonId" TEXT;
ALTER TABLE "Meme" ADD COLUMN "commentCount" INTEGER NOT NULL DEFAULT 0;
CREATE UNIQUE INDEX "Meme_publicId_key" ON "Meme"("publicId");
CREATE INDEX "Meme_authorAnonId_idx" ON "Meme"("authorAnonId");

ALTER TABLE "Notice" ADD COLUMN "publicId" TEXT;
ALTER TABLE "Notice" ADD COLUMN "authorAnonId" TEXT;
ALTER TABLE "Notice" ADD COLUMN "upvotes" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Notice" ADD COLUMN "downvotes" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Notice" ADD COLUMN "commentCount" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Notice" ADD COLUMN "mediaUrl" TEXT;
ALTER TABLE "Notice" ADD COLUMN "mediaType" TEXT;
CREATE UNIQUE INDEX "Notice_publicId_key" ON "Notice"("publicId");
CREATE INDEX "Notice_authorAnonId_idx" ON "Notice"("authorAnonId");

ALTER TABLE "PublicDemand" ADD COLUMN "publicId" TEXT;
ALTER TABLE "PublicDemand" ADD COLUMN "authorAnonId" TEXT;
ALTER TABLE "PublicDemand" ADD COLUMN "mediaUrl" TEXT;
ALTER TABLE "PublicDemand" ADD COLUMN "mediaType" TEXT;
ALTER TABLE "PublicDemand" ADD COLUMN "upvotes" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "PublicDemand" ADD COLUMN "downvotes" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "PublicDemand" ADD COLUMN "commentCount" INTEGER NOT NULL DEFAULT 0;
CREATE UNIQUE INDEX "PublicDemand_publicId_key" ON "PublicDemand"("publicId");
CREATE INDEX "PublicDemand_authorAnonId_idx" ON "PublicDemand"("authorAnonId");

-- Adding the column first also rejects partially upgraded databases that
-- already have public aliases. Never replace a previously assigned alias.
ALTER TABLE "PhoneIdentity" ADD COLUMN "anonId" TEXT;

-- Allocate eight independent base-36 characters without exposing phone data.
-- A unique-index collision aborts the transaction instead of merging accounts.
UPDATE "PhoneIdentity" SET "anonId" = 'jn-' ||
    substr('abcdefghijklmnopqrstuvwxyz0123456789', 1 + abs(random() % 36), 1) ||
    substr('abcdefghijklmnopqrstuvwxyz0123456789', 1 + abs(random() % 36), 1) ||
    substr('abcdefghijklmnopqrstuvwxyz0123456789', 1 + abs(random() % 36), 1) ||
    substr('abcdefghijklmnopqrstuvwxyz0123456789', 1 + abs(random() % 36), 1) ||
    substr('abcdefghijklmnopqrstuvwxyz0123456789', 1 + abs(random() % 36), 1) ||
    substr('abcdefghijklmnopqrstuvwxyz0123456789', 1 + abs(random() % 36), 1) ||
    substr('abcdefghijklmnopqrstuvwxyz0123456789', 1 + abs(random() % 36), 1) ||
    substr('abcdefghijklmnopqrstuvwxyz0123456789', 1 + abs(random() % 36), 1);

-- SQLite requires a table copy to enforce NOT NULL. No inbound FKs in the baseline.
CREATE TABLE "new_PhoneIdentity" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "phoneHash" TEXT NOT NULL,
    "anonId" TEXT NOT NULL,
    "phoneHint" TEXT NOT NULL,
    "verifiedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSeenAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
INSERT INTO "new_PhoneIdentity" ("anonId", "createdAt", "id", "lastSeenAt", "phoneHash", "phoneHint", "verifiedAt") SELECT "anonId", "createdAt", "id", "lastSeenAt", "phoneHash", "phoneHint", "verifiedAt" FROM "PhoneIdentity";
DROP TABLE "PhoneIdentity";
ALTER TABLE "new_PhoneIdentity" RENAME TO "PhoneIdentity";
CREATE UNIQUE INDEX "PhoneIdentity_phoneHash_key" ON "PhoneIdentity"("phoneHash");
CREATE UNIQUE INDEX "PhoneIdentity_anonId_key" ON "PhoneIdentity"("anonId");

-- CreateIndex
CREATE UNIQUE INDEX "CommunityShare_publicId_key" ON "CommunityShare"("publicId");

-- CreateIndex
CREATE INDEX "CommunityShare_createdAt_idx" ON "CommunityShare"("createdAt");

-- CreateIndex
CREATE INDEX "CommunityShare_authorAnonId_idx" ON "CommunityShare"("authorAnonId");

-- CreateIndex
CREATE INDEX "CommunityShare_city_idx" ON "CommunityShare"("city");

-- CreateIndex
CREATE INDEX "CommunityShare_state_idx" ON "CommunityShare"("state");

-- CreateIndex
CREATE UNIQUE INDEX "PhoneSettings_phoneHash_key" ON "PhoneSettings"("phoneHash");

-- CreateIndex
CREATE INDEX "PhoneSettings_phoneHash_idx" ON "PhoneSettings"("phoneHash");

-- CreateIndex
CREATE INDEX "AnonFollow_followingId_idx" ON "AnonFollow"("followingId");

-- CreateIndex
CREATE INDEX "AnonFollow_followerId_idx" ON "AnonFollow"("followerId");

-- CreateIndex
CREATE INDEX "AnonFollow_createdAt_idx" ON "AnonFollow"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "AnonFollow_followerId_followingId_key" ON "AnonFollow"("followerId", "followingId");

-- CreateIndex
CREATE INDEX "EngagementVote_targetType_targetId_idx" ON "EngagementVote"("targetType", "targetId");

-- CreateIndex
CREATE INDEX "EngagementVote_voterKey_idx" ON "EngagementVote"("voterKey");

-- CreateIndex
CREATE UNIQUE INDEX "EngagementVote_targetType_targetId_voterKey_key" ON "EngagementVote"("targetType", "targetId", "voterKey");

-- CreateIndex
CREATE INDEX "EngagementComment_targetType_targetId_createdAt_idx" ON "EngagementComment"("targetType", "targetId", "createdAt");

-- CreateIndex
CREATE INDEX "EngagementComment_parentId_idx" ON "EngagementComment"("parentId");

-- CreateIndex
CREATE INDEX "EngagementComment_authorAnonId_idx" ON "EngagementComment"("authorAnonId");

-- CreateIndex
CREATE INDEX "ContentFlag_targetType_targetId_idx" ON "ContentFlag"("targetType", "targetId");

-- CreateIndex
CREATE INDEX "ContentFlag_createdAt_idx" ON "ContentFlag"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "ContentFlag_targetType_targetId_reporterKey_key" ON "ContentFlag"("targetType", "targetId", "reporterKey");

-- CreateIndex
CREATE INDEX "VisitSession_visitorId_lastSeenAt_idx" ON "VisitSession"("visitorId", "lastSeenAt");

-- CreateIndex
CREATE INDEX "VisitSession_phoneHash_idx" ON "VisitSession"("phoneHash");

-- CreateIndex
CREATE INDEX "VisitSession_startedAt_idx" ON "VisitSession"("startedAt");

-- CreateIndex
CREATE INDEX "VisitSession_ipHash_idx" ON "VisitSession"("ipHash");

-- CreateIndex
CREATE INDEX "VisitEvent_sessionId_createdAt_idx" ON "VisitEvent"("sessionId", "createdAt");

-- CreateIndex
CREATE INDEX "VisitEvent_visitorId_createdAt_idx" ON "VisitEvent"("visitorId", "createdAt");

-- CreateIndex
CREATE INDEX "VisitEvent_kind_createdAt_idx" ON "VisitEvent"("kind", "createdAt");

-- CreateIndex
CREATE INDEX "VisitorPhoneLink_phoneHash_idx" ON "VisitorPhoneLink"("phoneHash");

-- CreateIndex
CREATE INDEX "VisitorPhoneLink_visitorId_idx" ON "VisitorPhoneLink"("visitorId");

-- CreateIndex
CREATE UNIQUE INDEX "VisitorPhoneLink_visitorId_phoneHash_key" ON "VisitorPhoneLink"("visitorId", "phoneHash");

-- CreateIndex
CREATE INDEX "MaintainerApplication_email_idx" ON "MaintainerApplication"("email");

-- CreateIndex
CREATE INDEX "MaintainerApplication_status_createdAt_idx" ON "MaintainerApplication"("status", "createdAt");

-- CreateIndex
CREATE INDEX "MaintainerApplication_createdAt_idx" ON "MaintainerApplication"("createdAt");

-- CreateIndex
CREATE INDEX "LandingFeedback_status_createdAt_idx" ON "LandingFeedback"("status", "createdAt");

-- CreateIndex
CREATE INDEX "LandingFeedback_createdAt_idx" ON "LandingFeedback"("createdAt");

-- CreateIndex
CREATE INDEX "Comment_authorAnonId_idx" ON "Comment"("authorAnonId");

-- CreateIndex
CREATE UNIQUE INDEX "Issue_publicId_key" ON "Issue"("publicId");

-- CreateIndex
CREATE UNIQUE INDEX "Proposal_publicId_key" ON "Proposal"("publicId");

COMMIT;
