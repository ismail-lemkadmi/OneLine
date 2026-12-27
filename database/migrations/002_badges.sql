INSERT INTO badges(code,title,description,metric,target) VALUES
('first','First Line','Publish a line','lines',1),
('fire','On Fire','Build a seven-day streak','streak',7),
('favorite','Crowd Favorite','Receive 100 likes','likes',100),
('daily','Daily Builder','Reach 30 days','streak',30),
('world','World Builder','Join five seasons','seasons',5) ON DUPLICATE KEY UPDATE id=badges.id;
