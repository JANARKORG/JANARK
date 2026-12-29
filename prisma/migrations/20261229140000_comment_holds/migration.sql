-- Active holds are a projection. ReviewEvent retains the immutable decision.
CREATE TABLE "CommentHold" (
  "flagId" TEXT NOT NULL,
  "commentId" TEXT NOT NULL,
  PRIMARY KEY ("flagId", "commentId"),
  CONSTRAINT "CommentHold_flagId_fkey" FOREIGN KEY ("flagId") REFERENCES "ContentFlag" ("id") ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT "CommentHold_commentId_fkey" FOREIGN KEY ("commentId") REFERENCES "EngagementComment" ("id") ON DELETE RESTRICT ON UPDATE RESTRICT
);
CREATE INDEX "CommentHold_commentId_idx" ON "CommentHold"("commentId");

CREATE TRIGGER "restrict_comment" AFTER INSERT ON "ReviewEvent"
WHEN NEW.action = 'restrict'
BEGIN
  INSERT INTO "CommentHold" ("flagId", "commentId")
  WITH RECURSIVE thread(id) AS (
    SELECT c.id FROM "EngagementComment" c JOIN "ContentFlag" f ON f.targetId = c.id
    WHERE f.id = NEW.flagId AND f.targetType = 'comment'
    UNION
    SELECT c.id FROM "EngagementComment" c JOIN thread ON c.parentId = thread.id
  )
  SELECT NEW.flagId, id FROM thread;
  SELECT CASE WHEN changes() = 0 THEN RAISE(ABORT, 'Missing comment') END;
END;

CREATE TRIGGER "restore_comment" AFTER INSERT ON "ReviewEvent"
WHEN NEW.action = 'restore'
BEGIN
  DELETE FROM "CommentHold" WHERE flagId = NEW.flagId;
  SELECT CASE WHEN changes() = 0 THEN RAISE(ABORT, 'Missing hold') END;
END;

CREATE TRIGGER "held_comment_no_reply" BEFORE INSERT ON "EngagementComment"
WHEN EXISTS (SELECT 1 FROM "CommentHold" WHERE commentId = NEW.parentId)
BEGIN
  SELECT RAISE(ABORT, 'Unavailable comment');
END;

CREATE TRIGGER "held_comment_no_edit" BEFORE UPDATE ON "EngagementComment"
WHEN EXISTS (SELECT 1 FROM "CommentHold" WHERE commentId IN (OLD.id, NEW.parentId))
BEGIN
  SELECT RAISE(ABORT, 'Unavailable comment');
END;
