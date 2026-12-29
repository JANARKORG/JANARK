-- Existing complaints have no inferred review or decision.
CREATE TABLE "ReviewEvent" (
    "flagId" TEXT NOT NULL,
    "revision" INTEGER NOT NULL,
    "reviewerId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "reason" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY ("flagId", "revision"),
    CONSTRAINT "ReviewEvent_flagId_fkey" FOREIGN KEY ("flagId") REFERENCES "ContentFlag" ("id") ON DELETE RESTRICT ON UPDATE RESTRICT
);

CREATE TABLE "ReviewAccess" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "reviewerId" TEXT NOT NULL,
    "flagId" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "ReviewAccess_flagId_createdAt_idx" ON "ReviewAccess"("flagId", "createdAt");
CREATE TRIGGER "ReviewEvent_no_update" BEFORE UPDATE ON "ReviewEvent"
BEGIN
  SELECT RAISE(ABORT, 'Review history is append-only');
END;
CREATE TRIGGER "ReviewEvent_no_delete" BEFORE DELETE ON "ReviewEvent"
BEGIN
  SELECT RAISE(ABORT, 'Review history is append-only');
END;
CREATE TRIGGER "ReviewAccess_no_update" BEFORE UPDATE ON "ReviewAccess"
BEGIN
  SELECT RAISE(ABORT, 'Review history is append-only');
END;
CREATE TRIGGER "ReviewAccess_no_delete" BEFORE DELETE ON "ReviewAccess"
BEGIN
  SELECT RAISE(ABORT, 'Review history is append-only');
END;
