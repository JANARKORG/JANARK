-- Do not retrofit missing historical authors or cascade deletion into evidence.
CREATE TRIGGER "CitizenReport_profile_insert" BEFORE INSERT ON "CitizenReport"
WHEN (NEW.authorAnonId IS NOT NULL OR NEW.authorHash IS NOT NULL) AND NOT EXISTS (
  SELECT 1 FROM PhoneIdentity i WHERE (NEW.authorAnonId IS NULL OR i.anonId = NEW.authorAnonId) AND (NEW.authorHash IS NULL OR i.phoneHash = NEW.authorHash)
  AND length(i.anonId) = 11 AND i.anonId GLOB 'jn-*' AND substr(i.anonId,4) NOT GLOB '*[^a-z0-9]*'
)
BEGIN
  SELECT RAISE(ABORT, 'Invalid author profile');
END;

CREATE TRIGGER "CitizenReport_profile_update" BEFORE UPDATE OF authorAnonId, authorHash ON "CitizenReport"
WHEN (NEW.authorAnonId IS NOT NULL OR NEW.authorHash IS NOT NULL) AND NOT EXISTS (
  SELECT 1 FROM PhoneIdentity i WHERE (NEW.authorAnonId IS NULL OR i.anonId = NEW.authorAnonId) AND (NEW.authorHash IS NULL OR i.phoneHash = NEW.authorHash)
  AND length(i.anonId) = 11 AND i.anonId GLOB 'jn-*' AND substr(i.anonId,4) NOT GLOB '*[^a-z0-9]*'
)
BEGIN
  SELECT RAISE(ABORT, 'Invalid author profile');
END;

CREATE TRIGGER "CommunityShare_profile_insert" BEFORE INSERT ON "CommunityShare"
WHEN (NEW.authorAnonId IS NOT NULL OR NEW.authorHash IS NOT NULL) AND NOT EXISTS (
  SELECT 1 FROM PhoneIdentity i WHERE (NEW.authorAnonId IS NULL OR i.anonId = NEW.authorAnonId) AND (NEW.authorHash IS NULL OR i.phoneHash = NEW.authorHash)
  AND length(i.anonId) = 11 AND i.anonId GLOB 'jn-*' AND substr(i.anonId,4) NOT GLOB '*[^a-z0-9]*'
)
BEGIN
  SELECT RAISE(ABORT, 'Invalid author profile');
END;

CREATE TRIGGER "CommunityShare_profile_update" BEFORE UPDATE OF authorAnonId, authorHash ON "CommunityShare"
WHEN (NEW.authorAnonId IS NOT NULL OR NEW.authorHash IS NOT NULL) AND NOT EXISTS (
  SELECT 1 FROM PhoneIdentity i WHERE (NEW.authorAnonId IS NULL OR i.anonId = NEW.authorAnonId) AND (NEW.authorHash IS NULL OR i.phoneHash = NEW.authorHash)
  AND length(i.anonId) = 11 AND i.anonId GLOB 'jn-*' AND substr(i.anonId,4) NOT GLOB '*[^a-z0-9]*'
)
BEGIN
  SELECT RAISE(ABORT, 'Invalid author profile');
END;

CREATE TRIGGER "PublicDemand_profile_insert" BEFORE INSERT ON "PublicDemand"
WHEN (NEW.authorAnonId IS NOT NULL OR NEW.authorHash IS NOT NULL) AND NOT EXISTS (
  SELECT 1 FROM PhoneIdentity i WHERE (NEW.authorAnonId IS NULL OR i.anonId = NEW.authorAnonId) AND (NEW.authorHash IS NULL OR i.phoneHash = NEW.authorHash)
  AND length(i.anonId) = 11 AND i.anonId GLOB 'jn-*' AND substr(i.anonId,4) NOT GLOB '*[^a-z0-9]*'
)
BEGIN
  SELECT RAISE(ABORT, 'Invalid author profile');
END;

CREATE TRIGGER "PublicDemand_profile_update" BEFORE UPDATE OF authorAnonId, authorHash ON "PublicDemand"
WHEN (NEW.authorAnonId IS NOT NULL OR NEW.authorHash IS NOT NULL) AND NOT EXISTS (
  SELECT 1 FROM PhoneIdentity i WHERE (NEW.authorAnonId IS NULL OR i.anonId = NEW.authorAnonId) AND (NEW.authorHash IS NULL OR i.phoneHash = NEW.authorHash)
  AND length(i.anonId) = 11 AND i.anonId GLOB 'jn-*' AND substr(i.anonId,4) NOT GLOB '*[^a-z0-9]*'
)
BEGIN
  SELECT RAISE(ABORT, 'Invalid author profile');
END;

CREATE TRIGGER "Meme_profile_insert" BEFORE INSERT ON "Meme"
WHEN (NEW.authorAnonId IS NOT NULL OR NEW.authorHash IS NOT NULL) AND NOT EXISTS (
  SELECT 1 FROM PhoneIdentity i WHERE (NEW.authorAnonId IS NULL OR i.anonId = NEW.authorAnonId) AND (NEW.authorHash IS NULL OR i.phoneHash = NEW.authorHash)
  AND length(i.anonId) = 11 AND i.anonId GLOB 'jn-*' AND substr(i.anonId,4) NOT GLOB '*[^a-z0-9]*'
)
BEGIN
  SELECT RAISE(ABORT, 'Invalid author profile');
END;

CREATE TRIGGER "Meme_profile_update" BEFORE UPDATE OF authorAnonId, authorHash ON "Meme"
WHEN (NEW.authorAnonId IS NOT NULL OR NEW.authorHash IS NOT NULL) AND NOT EXISTS (
  SELECT 1 FROM PhoneIdentity i WHERE (NEW.authorAnonId IS NULL OR i.anonId = NEW.authorAnonId) AND (NEW.authorHash IS NULL OR i.phoneHash = NEW.authorHash)
  AND length(i.anonId) = 11 AND i.anonId GLOB 'jn-*' AND substr(i.anonId,4) NOT GLOB '*[^a-z0-9]*'
)
BEGIN
  SELECT RAISE(ABORT, 'Invalid author profile');
END;

CREATE TRIGGER "EngagementComment_profile_insert" BEFORE INSERT ON "EngagementComment"
WHEN (NEW.authorAnonId IS NOT NULL OR NEW.authorHash IS NOT NULL) AND NOT EXISTS (
  SELECT 1 FROM PhoneIdentity i WHERE (NEW.authorAnonId IS NULL OR i.anonId = NEW.authorAnonId) AND (NEW.authorHash IS NULL OR i.phoneHash = NEW.authorHash)
  AND length(i.anonId) = 11 AND i.anonId GLOB 'jn-*' AND substr(i.anonId,4) NOT GLOB '*[^a-z0-9]*'
)
BEGIN
  SELECT RAISE(ABORT, 'Invalid author profile');
END;

CREATE TRIGGER "EngagementComment_profile_update" BEFORE UPDATE OF authorAnonId, authorHash ON "EngagementComment"
WHEN (NEW.authorAnonId IS NOT NULL OR NEW.authorHash IS NOT NULL) AND NOT EXISTS (
  SELECT 1 FROM PhoneIdentity i WHERE (NEW.authorAnonId IS NULL OR i.anonId = NEW.authorAnonId) AND (NEW.authorHash IS NULL OR i.phoneHash = NEW.authorHash)
  AND length(i.anonId) = 11 AND i.anonId GLOB 'jn-*' AND substr(i.anonId,4) NOT GLOB '*[^a-z0-9]*'
)
BEGIN
  SELECT RAISE(ABORT, 'Invalid author profile');
END;

CREATE TRIGGER "Comment_profile_insert" BEFORE INSERT ON "Comment"
WHEN (NEW.authorAnonId IS NOT NULL) AND NOT EXISTS (
  SELECT 1 FROM PhoneIdentity i WHERE (NEW.authorAnonId IS NULL OR i.anonId = NEW.authorAnonId)
  AND length(i.anonId) = 11 AND i.anonId GLOB 'jn-*' AND substr(i.anonId,4) NOT GLOB '*[^a-z0-9]*'
)
BEGIN
  SELECT RAISE(ABORT, 'Invalid author profile');
END;

CREATE TRIGGER "Comment_profile_update" BEFORE UPDATE OF authorAnonId ON "Comment"
WHEN (NEW.authorAnonId IS NOT NULL) AND NOT EXISTS (
  SELECT 1 FROM PhoneIdentity i WHERE (NEW.authorAnonId IS NULL OR i.anonId = NEW.authorAnonId)
  AND length(i.anonId) = 11 AND i.anonId GLOB 'jn-*' AND substr(i.anonId,4) NOT GLOB '*[^a-z0-9]*'
)
BEGIN
  SELECT RAISE(ABORT, 'Invalid author profile');
END;

CREATE TRIGGER "Notice_profile_insert" BEFORE INSERT ON "Notice"
WHEN (NEW.authorAnonId IS NOT NULL) AND NOT EXISTS (
  SELECT 1 FROM PhoneIdentity i WHERE (NEW.authorAnonId IS NULL OR i.anonId = NEW.authorAnonId)
  AND length(i.anonId) = 11 AND i.anonId GLOB 'jn-*' AND substr(i.anonId,4) NOT GLOB '*[^a-z0-9]*'
)
BEGIN
  SELECT RAISE(ABORT, 'Invalid author profile');
END;

CREATE TRIGGER "Notice_profile_update" BEFORE UPDATE OF authorAnonId ON "Notice"
WHEN (NEW.authorAnonId IS NOT NULL) AND NOT EXISTS (
  SELECT 1 FROM PhoneIdentity i WHERE (NEW.authorAnonId IS NULL OR i.anonId = NEW.authorAnonId)
  AND length(i.anonId) = 11 AND i.anonId GLOB 'jn-*' AND substr(i.anonId,4) NOT GLOB '*[^a-z0-9]*'
)
BEGIN
  SELECT RAISE(ABORT, 'Invalid author profile');
END;

CREATE TRIGGER "follow_profiles_insert" BEFORE INSERT ON AnonFollow
WHEN NEW.followerId = NEW.followingId OR
  (SELECT count(*) FROM PhoneIdentity WHERE anonId IN (NEW.followerId, NEW.followingId)
    AND length(anonId) = 11 AND anonId GLOB 'jn-*' AND substr(anonId,4) NOT GLOB '*[^a-z0-9]*') <> 2
BEGIN
  SELECT RAISE(ABORT, 'Invalid follow endpoints');
END;

CREATE TRIGGER "follow_profiles_update" BEFORE UPDATE OF followerId, followingId ON AnonFollow
WHEN NEW.followerId = NEW.followingId OR
  (SELECT count(*) FROM PhoneIdentity WHERE anonId IN (NEW.followerId, NEW.followingId)
    AND length(anonId) = 11 AND anonId GLOB 'jn-*' AND substr(anonId,4) NOT GLOB '*[^a-z0-9]*') <> 2
BEGIN
  SELECT RAISE(ABORT, 'Invalid follow endpoints');
END;

CREATE TRIGGER "linked_profile_delete" BEFORE DELETE ON PhoneIdentity
WHEN (
  EXISTS (SELECT 1 FROM "CitizenReport" WHERE authorAnonId = OLD.anonId OR authorHash = OLD.phoneHash) OR
  EXISTS (SELECT 1 FROM "CommunityShare" WHERE authorAnonId = OLD.anonId OR authorHash = OLD.phoneHash) OR
  EXISTS (SELECT 1 FROM "PublicDemand" WHERE authorAnonId = OLD.anonId OR authorHash = OLD.phoneHash) OR
  EXISTS (SELECT 1 FROM "Meme" WHERE authorAnonId = OLD.anonId OR authorHash = OLD.phoneHash) OR
  EXISTS (SELECT 1 FROM "EngagementComment" WHERE authorAnonId = OLD.anonId OR authorHash = OLD.phoneHash) OR
  EXISTS (SELECT 1 FROM "Comment" WHERE authorAnonId = OLD.anonId) OR
  EXISTS (SELECT 1 FROM "Notice" WHERE authorAnonId = OLD.anonId) OR
  EXISTS (SELECT 1 FROM AnonFollow WHERE OLD.anonId IN (followerId, followingId))
)
BEGIN
  SELECT RAISE(ABORT, 'Profile has linked records');
END;
CREATE TRIGGER "linked_profile_update" BEFORE UPDATE OF anonId, phoneHash ON PhoneIdentity
WHEN (NEW.anonId IS NOT OLD.anonId OR NEW.phoneHash IS NOT OLD.phoneHash) AND (
  EXISTS (SELECT 1 FROM "CitizenReport" WHERE authorAnonId = OLD.anonId OR authorHash = OLD.phoneHash) OR
  EXISTS (SELECT 1 FROM "CommunityShare" WHERE authorAnonId = OLD.anonId OR authorHash = OLD.phoneHash) OR
  EXISTS (SELECT 1 FROM "PublicDemand" WHERE authorAnonId = OLD.anonId OR authorHash = OLD.phoneHash) OR
  EXISTS (SELECT 1 FROM "Meme" WHERE authorAnonId = OLD.anonId OR authorHash = OLD.phoneHash) OR
  EXISTS (SELECT 1 FROM "EngagementComment" WHERE authorAnonId = OLD.anonId OR authorHash = OLD.phoneHash) OR
  EXISTS (SELECT 1 FROM "Comment" WHERE authorAnonId = OLD.anonId) OR
  EXISTS (SELECT 1 FROM "Notice" WHERE authorAnonId = OLD.anonId) OR
  EXISTS (SELECT 1 FROM AnonFollow WHERE OLD.anonId IN (followerId, followingId))
)
BEGIN
  SELECT RAISE(ABORT, 'Profile has linked records');
END;
