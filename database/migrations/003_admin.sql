-- One-time upgrade after 002_badges.sql
CREATE TABLE IF NOT EXISTS admin_audit (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    actor_id BIGINT UNSIGNED NOT NULL,
    event_name VARCHAR(48) NOT NULL,
    target_member BIGINT UNSIGNED,
    target_season BIGINT UNSIGNED,
    reason VARCHAR(500) NOT NULL,
    created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    FOREIGN KEY (actor_id) REFERENCES members(id),
    FOREIGN KEY (target_member) REFERENCES members(id),
    FOREIGN KEY (target_season) REFERENCES seasons(id),
    CHECK ((target_member IS NULL) <> (target_season IS NULL)),
    INDEX recent_admin_events (created_at, id)
) ENGINE=InnoDB;
