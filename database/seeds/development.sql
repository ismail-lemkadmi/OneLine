-- Fresh development databases only. All identifiers and accounts are fictional.
SET time_zone = '+00:00';
START TRANSACTION;
INSERT INTO members(id,github_id,display_name,country,role,onboarded_at) VALUES
(1,900000000001,'Ismail','Morocco','member',UTC_TIMESTAMP()),
(2,900000000002,'Yuki','Japan','member',UTC_TIMESTAMP()),
(3,900000000003,'Omar','Morocco','member',UTC_TIMESTAMP()),
(4,900000000004,'Lina','Brazil','moderator',UTC_TIMESTAMP());
INSERT INTO preferences(member_id) VALUES (1),(2),(3),(4);
INSERT INTO seasons(id,number,title,canvas,starts_at,ends_at,status) VALUES
(1,1,'The Blank Page','{"template":"blank"}',UTC_DATE()-INTERVAL 37 DAY,UTC_DATE()-INTERVAL 7 DAY,'archived'),
(2,2,'Pixel City','{"template":"city"}',UTC_DATE()-INTERVAL 7 DAY,UTC_DATE()+INTERVAL 23 DAY,'active');
INSERT INTO contributions(id,member_id,season_id,mode,source,published_at) VALUES
(1,1,1,'HTML','<h1>Hello, world!</h1>',UTC_DATE()-INTERVAL 12 DAY),
(2,2,2,'HTML','<p>Rooftop café</p>',UTC_DATE()-INTERVAL 3 DAY),
(3,3,2,'CSS','color: #3344ff;',UTC_DATE()-INTERVAL 2 DAY),
(4,1,2,'Actions','add("palm", 8, 4)',UTC_DATE()-INTERVAL 1 DAY);
INSERT INTO revisions(season_id,seq,contribution_id,kind,created_at)
SELECT season_id,ROW_NUMBER() OVER (PARTITION BY season_id ORDER BY published_at,id),id,'publish',published_at
FROM contributions;
INSERT INTO reactions(member_id,contribution_id) VALUES (2,4);
INSERT INTO badges(id,code,title,description,metric,target) VALUES
(1,'first','First Line','Publish a line','lines',1),
(2,'fire','On Fire','Build a seven-day streak','streak',7),
(3,'favorite','Crowd Favorite','Receive 100 likes','likes',100),
(4,'daily','Daily Builder','Reach 30 days','streak',30),
(5,'world','World Builder','Join five seasons','seasons',5);
INSERT INTO awards(id,member_id,badge_id) VALUES (1,1,1),(2,2,1),(3,3,1);
INSERT INTO threads(id,season_id,category,title) VALUES
(1,2,'discussion','What should we build next?'),(2,2,'ideas','Pitch a season');
INSERT INTO posts(id,thread_id,member_id,body) VALUES
(1,1,2,'A night market on the promenade?'),(2,1,3,'@Ismail I can add lanterns tomorrow.');
INSERT INTO mentions(post_id,member_id) VALUES (2,1);
INSERT INTO notifications(recipient_id,kind,actor_id,contribution_id) VALUES (1,'like',2,4);
INSERT INTO notifications(recipient_id,kind,actor_id,post_id) VALUES (1,'mention',3,2);
INSERT INTO notifications(recipient_id,kind,award_id) VALUES (1,'award',1);
INSERT INTO polls(id,season_id,question,opens_at,closes_at) VALUES
(1,2,'Next season',UTC_DATE()-INTERVAL 1 DAY,UTC_DATE()+INTERVAL 3 DAY);
INSERT INTO choices(poll_id,position,label) VALUES (1,1,'Retro internet'),(1,2,'Build a game');
INSERT INTO votes(member_id,poll_id,position) VALUES (2,1,1),(3,1,2);
INSERT INTO reports(id,contribution_id,reporter_id,reason) VALUES
(1,3,1,'Check readability'),(2,3,2,'Color contrast');
COMMIT;
