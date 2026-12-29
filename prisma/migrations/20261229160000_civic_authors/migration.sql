-- No reliable SQL author evidence for historical issues or proposals.
CREATE TABLE "IssueAuthor" (
  "issueId" TEXT NOT NULL PRIMARY KEY,
  "anonId" TEXT NOT NULL,
  CONSTRAINT "IssueAuthor_issueId_fkey" FOREIGN KEY ("issueId") REFERENCES "Issue" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "IssueAuthor_anonId_fkey" FOREIGN KEY ("anonId") REFERENCES "PhoneIdentity" ("anonId") ON DELETE RESTRICT ON UPDATE RESTRICT
);
CREATE INDEX "IssueAuthor_anonId_idx" ON "IssueAuthor"("anonId");
CREATE TABLE "ProposalAuthor" (
  "proposalId" TEXT NOT NULL PRIMARY KEY,
  "anonId" TEXT NOT NULL,
  CONSTRAINT "ProposalAuthor_proposalId_fkey" FOREIGN KEY ("proposalId") REFERENCES "Proposal" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "ProposalAuthor_anonId_fkey" FOREIGN KEY ("anonId") REFERENCES "PhoneIdentity" ("anonId") ON DELETE RESTRICT ON UPDATE RESTRICT
);
CREATE INDEX "ProposalAuthor_anonId_idx" ON "ProposalAuthor"("anonId");
