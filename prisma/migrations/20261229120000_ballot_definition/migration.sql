BEGIN IMMEDIATE;

-- Existing polls have no verified publication policy. Keep their evidence unchanged.
CREATE TABLE "BallotDefinition" (
  "proposalId" TEXT NOT NULL PRIMARY KEY,
  "policyVersion" INTEGER NOT NULL,
  "eligibility" TEXT NOT NULL,
  "opensAt" TEXT NOT NULL,
  "closesAt" TEXT,
  "policyJson" TEXT NOT NULL,
  FOREIGN KEY ("proposalId") REFERENCES "Proposal"("id") ON DELETE RESTRICT ON UPDATE RESTRICT
);

CREATE TRIGGER ballot_definition_locked BEFORE UPDATE ON BallotDefinition
BEGIN SELECT RAISE(ABORT, 'ballot definition locked'); END;
CREATE TRIGGER ballot_definition_retained BEFORE DELETE ON BallotDefinition
BEGIN SELECT RAISE(ABORT, 'ballot definition locked'); END;
CREATE TRIGGER ballot_definition_once BEFORE INSERT ON BallotDefinition
WHEN EXISTS (SELECT 1 FROM BallotDefinition WHERE proposalId = NEW.proposalId)
  OR EXISTS (SELECT 1 FROM Vote WHERE proposalId = NEW.proposalId)
BEGIN SELECT RAISE(ABORT, 'cannot redefine an existing ballot'); END;

CREATE TRIGGER ballot_wording_locked BEFORE UPDATE OF
  id, title, description, benefits, argumentsFor, argumentsAgainst, voteType, options,
  issueSlug, locationLevel, town, city, district, state, country, mediaUrl, mediaType ON Proposal
WHEN EXISTS (SELECT 1 FROM BallotDefinition WHERE proposalId = OLD.id)
  OR EXISTS (SELECT 1 FROM Vote WHERE proposalId = OLD.id)
BEGIN SELECT RAISE(ABORT, 'published ballot locked'); END;

COMMIT;
