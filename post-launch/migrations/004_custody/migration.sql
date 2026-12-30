CREATE TABLE CommunityTransfer (
 communityId TEXT NOT NULL PRIMARY KEY REFERENCES Community(id) ON DELETE CASCADE,
 fromAccount TEXT NOT NULL REFERENCES PhoneIdentity(id),
 toAccount TEXT NOT NULL REFERENCES PhoneIdentity(id),
 expiresAt DATETIME NOT NULL, CHECK (fromAccount<>toAccount)
);
CREATE TRIGGER TransferExpiry AFTER DELETE ON CommunityMembership
BEGIN
 DELETE FROM CommunityTransfer WHERE communityId=OLD.communityId AND (fromAccount=OLD.accountId OR toAccount=OLD.accountId);
END;
CREATE INDEX ParticipationCommand_expiry ON ParticipationCommand(createdAt);
CREATE INDEX ParticipationHistory_scope ON ParticipationHistory(scope,id);
