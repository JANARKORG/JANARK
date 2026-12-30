CREATE TABLE CommPolicy(
 account TEXT NOT NULL PRIMARY KEY REFERENCES PhoneIdentity(id),
 requests TEXT NOT NULL DEFAULT 'eligible' CHECK(requests IN ('eligible','following','approved','nobody')),
 alerts INTEGER NOT NULL DEFAULT 1, citations INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE CommBlock(
 account TEXT NOT NULL REFERENCES PhoneIdentity(id), peer TEXT NOT NULL REFERENCES PhoneIdentity(id),
 PRIMARY KEY(account,peer),CHECK(account<>peer)
);
CREATE TABLE CommThread(
 id TEXT NOT NULL PRIMARY KEY, sender TEXT NOT NULL REFERENCES PhoneIdentity(id), recipient TEXT NOT NULL REFERENCES PhoneIdentity(id),
 state TEXT NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','active','declined')),CHECK(sender<>recipient)
);
CREATE UNIQUE INDEX CommPair ON CommThread(min(sender,recipient),max(sender,recipient));
CREATE TABLE CommSeat(
 thread TEXT NOT NULL REFERENCES CommThread(id), account TEXT NOT NULL REFERENCES PhoneIdentity(id),
 muted INTEGER NOT NULL DEFAULT 0, archived INTEGER NOT NULL DEFAULT 0, seen INTEGER NOT NULL DEFAULT 0,
 PRIMARY KEY(thread,account)
);
CREATE INDEX CommInbox ON CommSeat(account,thread);
CREATE TRIGGER comm_seats AFTER INSERT ON CommThread BEGIN
 INSERT INTO CommSeat(thread,account) VALUES(NEW.id,NEW.sender),(NEW.id,NEW.recipient);
END;
CREATE TRIGGER comm_members BEFORE INSERT ON CommSeat WHEN NOT EXISTS(
 SELECT 1 FROM CommThread WHERE id=NEW.thread AND NEW.account IN (sender,recipient)
) BEGIN SELECT RAISE(ABORT,'NOT_PARTICIPANT'); END;
CREATE TABLE CommMessage(
 seq INTEGER PRIMARY KEY AUTOINCREMENT,id TEXT UNIQUE NOT NULL, thread TEXT NOT NULL, author TEXT NOT NULL,
 retry TEXT NOT NULL, sealed TEXT NOT NULL, sent INTEGER NOT NULL,
 FOREIGN KEY(thread,author) REFERENCES CommSeat(thread,account), UNIQUE(author,retry)
);
CREATE INDEX CommHistory ON CommMessage(thread,seq);
CREATE INDEX CommRate ON CommMessage(author,sent);
CREATE TABLE CommReport(
 id TEXT NOT NULL PRIMARY KEY, message TEXT NOT NULL REFERENCES CommMessage(id), reporter TEXT NOT NULL REFERENCES PhoneIdentity(id),
 reason TEXT NOT NULL,created INTEGER NOT NULL,UNIQUE(message,reporter)
);
CREATE TABLE CommAccess(seq INTEGER PRIMARY KEY AUTOINCREMENT,report TEXT NOT NULL REFERENCES CommReport(id),reviewer TEXT NOT NULL REFERENCES PhoneIdentity(id),at INTEGER NOT NULL);
CREATE TABLE CommLink(
 source TEXT NOT NULL,revision TEXT NOT NULL,position INTEGER NOT NULL,target TEXT NOT NULL,
 PRIMARY KEY(source,position)
);
CREATE INDEX CommInbound ON CommLink(target,source);
CREATE TABLE CommAlert(
 seq INTEGER PRIMARY KEY AUTOINCREMENT, recipient TEXT NOT NULL REFERENCES PhoneIdentity(id), actor TEXT NOT NULL REFERENCES PhoneIdentity(id),
 kind TEXT NOT NULL,source TEXT NOT NULL,target TEXT NOT NULL,created INTEGER NOT NULL,seen INTEGER NOT NULL DEFAULT 0,
 CHECK(actor<>recipient),UNIQUE(recipient,actor,kind,source,target)
);
CREATE INDEX CommAlerts ON CommAlert(recipient,seq);
CREATE TABLE CommPending(source TEXT NOT NULL PRIMARY KEY);
CREATE TRIGGER comm_notice_INSERT AFTER INSERT ON Notice BEGIN
 INSERT INTO CommPending(source) VALUES('notice:'||NEW.id) ON CONFLICT(source) DO NOTHING;
END;
CREATE TRIGGER comm_notice_UPDATE AFTER UPDATE OF description ON Notice BEGIN
 INSERT INTO CommPending(source) VALUES('notice:'||NEW.id) ON CONFLICT(source) DO NOTHING;
END;
CREATE TRIGGER comm_notice_DELETE AFTER DELETE ON Notice BEGIN
 INSERT INTO CommPending(source) VALUES('notice:'||OLD.id) ON CONFLICT(source) DO NOTHING;
END;
CREATE TRIGGER comm_report_INSERT AFTER INSERT ON CitizenReport BEGIN
 INSERT INTO CommPending(source) VALUES('report:'||NEW.id) ON CONFLICT(source) DO NOTHING;
END;
CREATE TRIGGER comm_report_UPDATE AFTER UPDATE OF body ON CitizenReport BEGIN
 INSERT INTO CommPending(source) VALUES('report:'||NEW.id) ON CONFLICT(source) DO NOTHING;
END;
CREATE TRIGGER comm_report_DELETE AFTER DELETE ON CitizenReport BEGIN
 INSERT INTO CommPending(source) VALUES('report:'||OLD.id) ON CONFLICT(source) DO NOTHING;
END;
CREATE TRIGGER comm_petition_INSERT AFTER INSERT ON PublicDemand BEGIN
 INSERT INTO CommPending(source) VALUES('petition:'||NEW.id) ON CONFLICT(source) DO NOTHING;
END;
CREATE TRIGGER comm_petition_UPDATE AFTER UPDATE OF body ON PublicDemand BEGIN
 INSERT INTO CommPending(source) VALUES('petition:'||NEW.id) ON CONFLICT(source) DO NOTHING;
END;
CREATE TRIGGER comm_petition_DELETE AFTER DELETE ON PublicDemand BEGIN
 INSERT INTO CommPending(source) VALUES('petition:'||OLD.id) ON CONFLICT(source) DO NOTHING;
END;
CREATE TRIGGER comm_issue_INSERT AFTER INSERT ON Issue BEGIN
 INSERT INTO CommPending(source) VALUES('issue:'||NEW.id) ON CONFLICT(source) DO NOTHING;
END;
CREATE TRIGGER comm_issue_UPDATE AFTER UPDATE OF summary ON Issue BEGIN
 INSERT INTO CommPending(source) VALUES('issue:'||NEW.id) ON CONFLICT(source) DO NOTHING;
END;
CREATE TRIGGER comm_issue_DELETE AFTER DELETE ON Issue BEGIN
 INSERT INTO CommPending(source) VALUES('issue:'||OLD.id) ON CONFLICT(source) DO NOTHING;
END;
CREATE TRIGGER comm_vote_INSERT AFTER INSERT ON Proposal BEGIN
 INSERT INTO CommPending(source) VALUES('vote:'||NEW.id) ON CONFLICT(source) DO NOTHING;
END;
CREATE TRIGGER comm_vote_UPDATE AFTER UPDATE OF description ON Proposal BEGIN
 INSERT INTO CommPending(source) VALUES('vote:'||NEW.id) ON CONFLICT(source) DO NOTHING;
END;
CREATE TRIGGER comm_vote_DELETE AFTER DELETE ON Proposal BEGIN
 INSERT INTO CommPending(source) VALUES('vote:'||OLD.id) ON CONFLICT(source) DO NOTHING;
END;
CREATE TRIGGER comm_comment_INSERT AFTER INSERT ON EngagementComment BEGIN
 INSERT INTO CommPending(source) VALUES('comment:'||NEW.id) ON CONFLICT(source) DO NOTHING;
END;
CREATE TRIGGER comm_comment_UPDATE AFTER UPDATE OF body ON EngagementComment BEGIN
 INSERT INTO CommPending(source) VALUES('comment:'||NEW.id) ON CONFLICT(source) DO NOTHING;
END;
CREATE TRIGGER comm_comment_DELETE AFTER DELETE ON EngagementComment BEGIN
 INSERT INTO CommPending(source) VALUES('comment:'||OLD.id) ON CONFLICT(source) DO NOTHING;
END;
CREATE TRIGGER comm_share_INSERT AFTER INSERT ON CommunityShare BEGIN
 INSERT INTO CommPending(source) VALUES('share:'||NEW.id) ON CONFLICT(source) DO NOTHING;
END;
CREATE TRIGGER comm_share_UPDATE AFTER UPDATE OF caption ON CommunityShare BEGIN
 INSERT INTO CommPending(source) VALUES('share:'||NEW.id) ON CONFLICT(source) DO NOTHING;
END;
CREATE TRIGGER comm_share_DELETE AFTER DELETE ON CommunityShare BEGIN
 INSERT INTO CommPending(source) VALUES('share:'||OLD.id) ON CONFLICT(source) DO NOTHING;
END;
CREATE TRIGGER comm_meme_INSERT AFTER INSERT ON Meme BEGIN
 INSERT INTO CommPending(source) VALUES('meme:'||NEW.id) ON CONFLICT(source) DO NOTHING;
END;
CREATE TRIGGER comm_meme_UPDATE AFTER UPDATE OF caption ON Meme BEGIN
 INSERT INTO CommPending(source) VALUES('meme:'||NEW.id) ON CONFLICT(source) DO NOTHING;
END;
CREATE TRIGGER comm_meme_DELETE AFTER DELETE ON Meme BEGIN
 INSERT INTO CommPending(source) VALUES('meme:'||OLD.id) ON CONFLICT(source) DO NOTHING;
END;
CREATE TRIGGER comm_entry_INSERT AFTER INSERT ON ParticipationEntry BEGIN
 INSERT INTO CommPending(source) VALUES('entry:'||NEW.id) ON CONFLICT(source) DO NOTHING;
END;
CREATE TRIGGER comm_entry_UPDATE AFTER UPDATE OF body ON ParticipationEntry BEGIN
 INSERT INTO CommPending(source) VALUES('entry:'||NEW.id) ON CONFLICT(source) DO NOTHING;
END;
CREATE TRIGGER comm_entry_DELETE AFTER DELETE ON ParticipationEntry BEGIN
 INSERT INTO CommPending(source) VALUES('entry:'||OLD.id) ON CONFLICT(source) DO NOTHING;
END;
CREATE TRIGGER comm_community_INSERT AFTER INSERT ON Community BEGIN
 INSERT INTO CommPending(source) VALUES('community:'||NEW.id) ON CONFLICT(source) DO NOTHING;
END;
CREATE TRIGGER comm_community_UPDATE AFTER UPDATE OF description ON Community BEGIN
 INSERT INTO CommPending(source) VALUES('community:'||NEW.id) ON CONFLICT(source) DO NOTHING;
END;
CREATE TRIGGER comm_community_DELETE AFTER DELETE ON Community BEGIN
 INSERT INTO CommPending(source) VALUES('community:'||OLD.id) ON CONFLICT(source) DO NOTHING;
END;
CREATE TRIGGER comm_event_INSERT AFTER INSERT ON CivicEvent BEGIN
 INSERT INTO CommPending(source) VALUES('event:'||NEW.id) ON CONFLICT(source) DO NOTHING;
END;
CREATE TRIGGER comm_event_UPDATE AFTER UPDATE OF approvedVersion ON CivicEvent BEGIN
 INSERT INTO CommPending(source) VALUES('event:'||NEW.id) ON CONFLICT(source) DO NOTHING;
END;
CREATE TRIGGER comm_event_DELETE AFTER DELETE ON CivicEvent BEGIN
 INSERT INTO CommPending(source) VALUES('event:'||OLD.id) ON CONFLICT(source) DO NOTHING;
END;
CREATE TRIGGER comm_follow_INSERT AFTER INSERT ON AnonFollow BEGIN
 INSERT INTO CommPending(source) VALUES('follow:'||NEW.id) ON CONFLICT(source) DO NOTHING;
END;
CREATE TRIGGER comm_follow_UPDATE AFTER UPDATE OF followingId ON AnonFollow BEGIN
 INSERT INTO CommPending(source) VALUES('follow:'||NEW.id) ON CONFLICT(source) DO NOTHING;
END;
CREATE TRIGGER comm_follow_DELETE AFTER DELETE ON AnonFollow BEGIN
 INSERT INTO CommPending(source) VALUES('follow:'||OLD.id) ON CONFLICT(source) DO NOTHING;
END;
CREATE VIEW CommCivic AS
 SELECT 'issue' kind,i.id,i.publicId,i.title,i.summary body,a.anonId owner,NULL hash,i.slug route FROM Issue i LEFT JOIN IssueAuthor a ON a.issueId=i.id
 UNION ALL SELECT 'vote',v.id,v.publicId,v.title,v.description,a.anonId,NULL,v.id FROM Proposal v LEFT JOIN ProposalAuthor a ON a.proposalId=v.id
 UNION ALL SELECT 'notice',id,publicId,title,description,authorAnonId,NULL,id FROM Notice
 UNION ALL SELECT 'report',id,publicId,title,body,authorAnonId,authorHash,id FROM CitizenReport
 UNION ALL SELECT 'petition',id,publicId,title,body,authorAnonId,authorHash,id FROM PublicDemand
 UNION ALL SELECT 'share',id,publicId,substr(caption,1,100),caption,authorAnonId,authorHash,id FROM CommunityShare
 UNION ALL SELECT 'meme',id,publicId,title,caption,authorAnonId,authorHash,id FROM Meme
 UNION ALL SELECT 'event',e.id,e.publicId,r.title,r.purpose,p.anonId,NULL,e.publicId
 FROM CivicEvent e JOIN EventRevision r ON r.eventId=e.id AND r.version=e.approvedVersion JOIN PhoneIdentity p ON p.id=e.organiserId
 WHERE e.enforcement='visible' AND r.review='approved' AND (r.organiserLabel=p.anonId OR r.provenance='verified-organisation')
 UNION ALL SELECT 'community',c.id,c.publicId,c.name,c.description,NULL,NULL,s.slug
 FROM Community c JOIN CommunitySlug s ON s.communityId=c.id AND s.current=1 WHERE c.visibility='public' AND c.state='active'
 AND julianday(c.approvedAt)<=julianday('now') AND julianday(c.coverageUntil)>julianday('now');
