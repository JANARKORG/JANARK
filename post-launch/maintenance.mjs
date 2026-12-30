// Local disposable stores only. No personal identifiers in maintenance output.
export function maintain(db){
  db.exec(`BEGIN IMMEDIATE;
    DELETE FROM CommunityTransfer WHERE expiresAt<=CURRENT_TIMESTAMP;
    DELETE FROM ParticipationCommand WHERE createdAt < datetime('now','-1 day');
    DELETE FROM WriteReceipt WHERE operation='participation.v1' AND julianday(createdAt)<julianday('now','-1 day');
    DELETE FROM ParticipationDraft WHERE state='draft' AND updatedAt < datetime('now','-30 days');
    DELETE FROM EventRegistration WHERE holdUntil<=CURRENT_TIMESTAMP OR eventId IN (
      SELECT e.id FROM CivicEvent e JOIN EventRevision r ON e.id=r.eventId AND r.version=e.approvedVersion
      WHERE julianday(r.endsAt)<=julianday('now') OR e.sensitive=1);
    DELETE FROM RegistrationDecision WHERE eventId IN (
      SELECT e.id FROM CivicEvent e JOIN EventRevision r ON e.id=r.eventId AND r.version=e.approvedVersion
      WHERE julianday(r.startsAt)<=julianday('now') OR e.sensitive=1);
    DELETE FROM EventPreference WHERE eventId IN (
      SELECT e.id FROM CivicEvent e JOIN EventRevision r ON e.id=r.eventId AND r.version=e.approvedVersion
      WHERE julianday(r.endsAt)<=julianday('now'));
    COMMIT;`);
}
