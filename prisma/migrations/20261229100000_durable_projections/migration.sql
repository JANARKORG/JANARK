BEGIN IMMEDIATE;

ALTER TABLE "CitizenReport" ADD COLUMN "topicTagsJson" TEXT NOT NULL DEFAULT '[]';

-- CreateTable
CREATE TABLE "WriteReceipt" (
    "actor" TEXT NOT NULL,
    "operation" TEXT NOT NULL,
    "requestId" TEXT NOT NULL,
    "fingerprint" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,

    PRIMARY KEY ("actor", "operation", "requestId")
);

-- CreateTable
CREATE TABLE "ProjectionJob" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "kind" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "effect" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "availableAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "deliveredAt" DATETIME
);

-- CreateIndex
CREATE INDEX "ProjectionJob_deliveredAt_id_idx" ON "ProjectionJob"("deliveredAt", "id");

-- CreateIndex
CREATE INDEX "ProjectionJob_kind_entityId_id_idx" ON "ProjectionJob"("kind", "entityId", "id");

COMMIT;
