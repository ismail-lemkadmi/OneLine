-- MySQL 8.4, InnoDB. Apply once to an empty database.
SET NAMES utf8mb4;
SET time_zone = '+00:00';
SET default_storage_engine = InnoDB;

CREATE TABLE members (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    github_id BIGINT UNSIGNED NOT NULL UNIQUE,
    display_name VARCHAR(24) NOT NULL,
    country VARCHAR(40), experience VARCHAR(50), bio VARCHAR(180),
    role ENUM('member','moderator','admin') NOT NULL DEFAULT 'member',
    enabled BOOLEAN NOT NULL DEFAULT TRUE,
    joined_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    onboarded_at DATETIME(6),
    CHECK (CHAR_LENGTH(TRIM(display_name)) > 0)
);

CREATE TABLE preferences (
    member_id BIGINT UNSIGNED PRIMARY KEY,
    theme ENUM('dark','light') NOT NULL DEFAULT 'dark',
    font_size TINYINT UNSIGNED NOT NULL DEFAULT 14,
    hide_country BOOLEAN NOT NULL DEFAULT FALSE,
    hide_work BOOLEAN NOT NULL DEFAULT FALSE,
    mute_likes BOOLEAN NOT NULL DEFAULT FALSE,
    mute_mentions BOOLEAN NOT NULL DEFAULT FALSE,
    FOREIGN KEY (member_id) REFERENCES members(id),
    CHECK (font_size IN (12,14,16,18,20))
);

CREATE TABLE sessions (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    member_id BIGINT UNSIGNED NOT NULL,
    token_digest BINARY(32) NOT NULL UNIQUE,
    created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    expires_at DATETIME(6) NOT NULL, revoked_at DATETIME(6),
    FOREIGN KEY (member_id) REFERENCES members(id),
    INDEX (expires_at),
    CHECK (expires_at > created_at)
);

CREATE TABLE seasons (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    number INT UNSIGNED NOT NULL UNIQUE,
    title VARCHAR(100) NOT NULL,
    canvas JSON NOT NULL,
    starts_at DATETIME(6) NOT NULL, ends_at DATETIME(6) NOT NULL,
    status ENUM('planned','active','archived') NOT NULL DEFAULT 'planned',
    active_slot TINYINT GENERATED ALWAYS AS (IF(status='active',1,NULL)) STORED UNIQUE,
    CHECK (ends_at > starts_at)
);

CREATE TABLE contributions (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    member_id BIGINT UNSIGNED NOT NULL,
    season_id BIGINT UNSIGNED NOT NULL,
    mode ENUM('HTML','CSS','Actions') NOT NULL,
    source VARCHAR(200) NOT NULL,
    published_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    utc_day DATE GENERATED ALWAYS AS (DATE(published_at)) STORED,
    hidden_at DATETIME(6),
    UNIQUE KEY one_per_day (member_id,utc_day),
    UNIQUE (season_id,id),
    INDEX feed (season_id,hidden_at,published_at),
    FOREIGN KEY (member_id) REFERENCES members(id),
    FOREIGN KEY (season_id) REFERENCES seasons(id),
    CHECK (REGEXP_LIKE(source,'[^[:space:]]') AND LOCATE(CHAR(10),source)=0 AND LOCATE(CHAR(13),source)=0)
);

CREATE TABLE reports (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    contribution_id BIGINT UNSIGNED NOT NULL,
    reporter_id BIGINT UNSIGNED NOT NULL,
    reason VARCHAR(120) NOT NULL, details VARCHAR(500),
    submitted_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    FOREIGN KEY (contribution_id) REFERENCES contributions(id),
    FOREIGN KEY (reporter_id) REFERENCES members(id)
);

CREATE TABLE decisions (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    report_id BIGINT UNSIGNED NOT NULL,
    reviewer_id BIGINT UNSIGNED NOT NULL,
    action ENUM('hide','dismiss','undo') NOT NULL,
    reason VARCHAR(500) NOT NULL,
    decided_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    reverses_id BIGINT UNSIGNED UNIQUE,
    FOREIGN KEY (report_id) REFERENCES reports(id),
    FOREIGN KEY (reviewer_id) REFERENCES members(id),
    FOREIGN KEY (reverses_id) REFERENCES decisions(id),
    CHECK ((action='undo') = (reverses_id IS NOT NULL))
);

CREATE TABLE revisions (
    season_id BIGINT UNSIGNED NOT NULL,
    seq BIGINT UNSIGNED NOT NULL,
    contribution_id BIGINT UNSIGNED UNIQUE,
    decision_id BIGINT UNSIGNED UNIQUE,
    kind ENUM('publish','hide','restore') NOT NULL,
    created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    PRIMARY KEY (season_id,seq),
    FOREIGN KEY (season_id) REFERENCES seasons(id),
    FOREIGN KEY (season_id,contribution_id) REFERENCES contributions(season_id,id),
    FOREIGN KEY (decision_id) REFERENCES decisions(id),
    CHECK (seq > 0),
    CHECK ((kind='publish' AND contribution_id IS NOT NULL AND decision_id IS NULL)
        OR (kind IN ('hide','restore') AND contribution_id IS NULL AND decision_id IS NOT NULL))
);

CREATE TABLE reactions (
    member_id BIGINT UNSIGNED NOT NULL, contribution_id BIGINT UNSIGNED NOT NULL,
    created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    PRIMARY KEY (member_id,contribution_id),
    FOREIGN KEY (member_id) REFERENCES members(id),
    FOREIGN KEY (contribution_id) REFERENCES contributions(id)
);

CREATE TABLE badges (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    code VARCHAR(40) NOT NULL UNIQUE, title VARCHAR(80) NOT NULL,
    description VARCHAR(200) NOT NULL, metric VARCHAR(40) NOT NULL,
    target INT UNSIGNED NOT NULL CHECK (target>0)
);

CREATE TABLE awards (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    member_id BIGINT UNSIGNED NOT NULL, badge_id INT UNSIGNED NOT NULL,
    unlocked_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    UNIQUE (member_id,badge_id),
    FOREIGN KEY (member_id) REFERENCES members(id),
    FOREIGN KEY (badge_id) REFERENCES badges(id)
);

CREATE TABLE threads (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    season_id BIGINT UNSIGNED NOT NULL,
    category ENUM('discussion','ideas') NOT NULL, title VARCHAR(160) NOT NULL,
    opened_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    FOREIGN KEY (season_id) REFERENCES seasons(id)
);

CREATE TABLE posts (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    thread_id BIGINT UNSIGNED NOT NULL, member_id BIGINT UNSIGNED NOT NULL,
    body VARCHAR(240) NOT NULL CHECK (CHAR_LENGTH(TRIM(body))>0),
    published_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    INDEX (thread_id,published_at),
    FOREIGN KEY (thread_id) REFERENCES threads(id),
    FOREIGN KEY (member_id) REFERENCES members(id)
);

CREATE TABLE mentions (
    post_id BIGINT UNSIGNED NOT NULL, member_id BIGINT UNSIGNED NOT NULL,
    PRIMARY KEY (post_id,member_id),
    FOREIGN KEY (post_id) REFERENCES posts(id),
    FOREIGN KEY (member_id) REFERENCES members(id)
);

CREATE TABLE polls (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    season_id BIGINT UNSIGNED NOT NULL, question VARCHAR(200) NOT NULL,
    opens_at DATETIME(6) NOT NULL, closes_at DATETIME(6) NOT NULL,
    FOREIGN KEY (season_id) REFERENCES seasons(id),
    CHECK (opens_at < closes_at)
);

CREATE TABLE choices (
    poll_id BIGINT UNSIGNED NOT NULL, position SMALLINT UNSIGNED NOT NULL,
    label VARCHAR(100) NOT NULL,
    PRIMARY KEY (poll_id,position), UNIQUE (poll_id,label),
    FOREIGN KEY (poll_id) REFERENCES polls(id)
);

CREATE TABLE votes (
    member_id BIGINT UNSIGNED NOT NULL,
    poll_id BIGINT UNSIGNED NOT NULL, position SMALLINT UNSIGNED NOT NULL,
    selected_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    PRIMARY KEY (member_id,poll_id),
    FOREIGN KEY (member_id) REFERENCES members(id),
    FOREIGN KEY (poll_id,position) REFERENCES choices(poll_id,position)
);

CREATE TABLE notifications (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    recipient_id BIGINT UNSIGNED NOT NULL, actor_id BIGINT UNSIGNED,
    kind ENUM('like','mention','award','reminder','level') NOT NULL,
    contribution_id BIGINT UNSIGNED, post_id BIGINT UNSIGNED, award_id BIGINT UNSIGNED UNIQUE,
    created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), read_at DATETIME(6),
    INDEX inbox (recipient_id,read_at,created_at),
    FOREIGN KEY (recipient_id) REFERENCES members(id),
    FOREIGN KEY (actor_id) REFERENCES members(id),
    FOREIGN KEY (contribution_id) REFERENCES contributions(id),
    FOREIGN KEY (post_id) REFERENCES posts(id),
    FOREIGN KEY (award_id) REFERENCES awards(id),
    CHECK ((kind='like')=(contribution_id IS NOT NULL)
       AND (kind='mention')=(post_id IS NOT NULL)
       AND (kind='award')=(award_id IS NOT NULL)
       AND (kind IN ('like','mention'))=(actor_id IS NOT NULL))
);
