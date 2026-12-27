<?php
declare(strict_types=1);

require_once __DIR__.'/Progress.php';

final class SeasonStore
{
    public function __construct(private PDO $db) {}

    private function query(string $sql, array $args = []): PDOStatement
    {
        $statement = $this->db->prepare($sql);
        $statement->execute($args);
        return $statement;
    }

    private function transaction(callable $work): mixed
    {
        $this->db->beginTransaction();
        try {
            $result = $work();
            $this->db->commit();
            return $result;
        } catch (Throwable $error) {
            $this->db->rollBack();
            throw $error;
        }
    }

    // All writers lock the season before allocating a replay sequence.
    private function revision(int $season, string $kind, ?int $line, ?int $decision): int
    {
        $last = $this->query('SELECT seq FROM revisions WHERE season_id=? ORDER BY seq DESC LIMIT 1 FOR UPDATE',
            [$season])->fetchColumn();
        $seq = (int)$last + 1;
        $this->query('INSERT INTO revisions(season_id,seq,kind,contribution_id,decision_id) VALUES(?,?,?,?,?)',
            [$season,$seq,$kind,$line,$decision]);
        return $seq;
    }

    public function publish(int $member, int $season, string $mode, string $source, ?int $base = null): int
    {
        $rules = [
            'HTML' => '~^<(h1|p|strong|em|button)>[^<>]+</\1>$~iuD',
            'CSS' => '~^(?:(?:color|background-color)\s*:\s*#[a-f0-9]{6}|font-size\s*:\s*(?:1[2-9]|[23]\d|4[0-8])px);?$~iD',
            'Actions' => '~^add\("(palm|star|cat|lamp)",\s*(10|\d),\s*(10|\d)\);?$~D'
        ];
        if (!isset($rules[$mode]) || !preg_match('~^[^\r\n\x00]{1,200}$~uD', $source)
            || !preg_match($rules[$mode], trim($source))) {
            throw new DomainException('Invalid line');
        }
        return $this->transaction(function () use ($member,$season,$mode,$source,$base) {
            $this->query('SELECT id FROM seasons WHERE id=? FOR UPDATE', [$season]);
            if ($base !== null) {
                $last = $this->query('SELECT seq FROM revisions WHERE season_id=? ORDER BY seq DESC LIMIT 1 FOR UPDATE',
                    [$season])->fetchColumn();
                if ($base !== (int)$last) throw new DomainException('Revision changed');
            }
            $result = $this->query("INSERT INTO contributions(member_id,season_id,mode,source,published_at)
                SELECT m.id,s.id,?,?,UTC_TIMESTAMP(6) FROM members m JOIN seasons s ON s.id=?
                WHERE m.id=? AND m.enabled=1 AND s.status='active'
                AND UTC_TIMESTAMP(6)>=s.starts_at AND UTC_TIMESTAMP(6)<s.ends_at",
                [$mode,$source,$season,$member]);
            if (!$result->rowCount()) {
                throw new DomainException('Unavailable season or member');
            }
            $seq = $this->revision($season,'publish',(int)$this->db->lastInsertId(),null);
            Progress::unlock($this->db,$member,true);
            return $seq;
        });
    }

    public function vote(int $member, int $poll, int $choice): void
    {
        $this->transaction(function () use ($member,$poll,$choice) {
            $this->query('SELECT id FROM polls WHERE id=? FOR UPDATE',[$poll]);
            $valid = $this->query('SELECT id FROM polls WHERE id=? AND EXISTS (SELECT 1 FROM seasons WHERE seasons.id=polls.season_id AND active_slot=1 AND UTC_TIMESTAMP(6)>=starts_at AND UTC_TIMESTAMP(6)<ends_at) AND UTC_TIMESTAMP(6)>=opens_at
                AND UTC_TIMESTAMP(6)<closes_at AND (SELECT COUNT(*) FROM choices WHERE poll_id=?)>=2',
                [$poll,$poll])->fetchColumn();
            if (!$valid) {
                throw new DomainException('Poll closed');
            }
            $this->query('INSERT INTO votes(member_id,poll_id,position) VALUES(?,?,?)
                ON DUPLICATE KEY UPDATE position=?, selected_at=UTC_TIMESTAMP(6)',[$member,$poll,$choice,$choice]);
        });
    }

    public function moderate(int $reviewer, int $report, string $action, string $reason): void
    {
        $this->transaction(function () use ($reviewer,$report,$action,$reason) {
            $target = $this->query('SELECT c.id,c.season_id FROM reports r
                JOIN contributions c ON c.id=r.contribution_id WHERE r.id=?',[$report])->fetch();
            if (!$target || !in_array($action,['hide','dismiss','undo'],true) || !trim($reason) || !preg_match('/^.{1,500}$/usD',$reason)) {
                throw new DomainException('Invalid decision');
            }
            $season = (int)$target['season_id'];
            $this->query('SELECT id FROM seasons WHERE id=? FOR UPDATE',[$season]);
            $allowed = $this->query("SELECT id FROM members WHERE id=? AND enabled=1
                AND role IN ('moderator','admin') FOR SHARE",[$reviewer])->fetchColumn();
            if (!$allowed) {
                throw new DomainException('Moderator required');
            }
            $wasHidden = $this->query('SELECT hidden_at IS NOT NULL FROM contributions WHERE id=? FOR UPDATE',
                [$target['id']])->fetchColumn();
            // Use locking reads to include decisions committed while waiting for the season.
            $active = "SELECT d.id FROM decisions d JOIN reports r ON r.id=d.report_id
                LEFT JOIN decisions u ON u.reverses_id=d.id WHERE u.id IS NULL AND d.action<>'undo'";
            $prior = $this->query($active.' AND r.id=? FOR UPDATE',[$report])->fetchColumn();
            if ((bool)$prior !== ($action==='undo')) {
                throw new DomainException('Invalid report transition');
            }
            $this->query('INSERT INTO decisions(report_id,reviewer_id,action,reason,reverses_id) VALUES(?,?,?,?,?)',
                [$report,$reviewer,$action,$reason,$prior ?: null]);
            $decision = (int)$this->db->lastInsertId();
            $hidden = $this->query($active." AND r.contribution_id=? AND d.action='hide' FOR UPDATE",
                [$target['id']])->fetchColumn();
            if ((bool)$hidden !== (bool)$wasHidden) {
                $this->query('UPDATE contributions SET hidden_at=IF(?,UTC_TIMESTAMP(6),NULL) WHERE id=?',
                    [(int)(bool)$hidden,$target['id']]);
                $this->revision($season,$hidden?'hide':'restore',null,$decision);
            }
        });
    }

    /** One consistent snapshot, including revisions beyond the public activity feed. */
    public function canvas(): array
    {
        return $this->transaction(function () {
            $season = $this->query("SELECT id,number,title,canvas,
                TIMESTAMPDIFF(DAY,starts_at,UTC_TIMESTAMP(6))+1 AS dayNumber,
                CEIL(TIMESTAMPDIFF(SECOND,starts_at,ends_at)/86400) AS duration,
                UNIX_TIMESTAMP() AS clock
                FROM seasons WHERE status='active' AND starts_at<=UTC_TIMESTAMP(6)
                AND ends_at>UTC_TIMESTAMP(6)")->fetch();
            if (!$season) return ['season'=>null];
            $season['canvas'] = json_decode($season['canvas'],true,32,JSON_THROW_ON_ERROR);
            $params = [$season['id']];
            $revision = (int)$this->query('SELECT MAX(seq) FROM revisions WHERE season_id=?',
                $params)->fetchColumn();
            $lines = $this->query("SELECT r.seq,c.mode,c.source,
                IF(p.hide_work,'Anonymous',m.display_name) AS author
                FROM revisions r JOIN contributions c ON c.id=r.contribution_id
                JOIN members m ON m.id=c.member_id JOIN preferences p ON p.member_id=m.id
                WHERE r.season_id=? AND c.hidden_at IS NULL ORDER BY r.seq", $params)->fetchAll();
            return compact('season','revision','lines');
        });
    }

    public function overview(): array
    {
        return $this->transaction(function () {
            $season = $this->query("SELECT id,number,title FROM seasons WHERE status='active'
                AND UTC_TIMESTAMP(6)>=starts_at AND UTC_TIMESTAMP(6)<ends_at")->fetch();
            if (!$season) {
                return ['season'=>null];
            }
            $params = [$season['id']];
            $stats = $this->query('SELECT COUNT(*) AS total,COUNT(DISTINCT c.member_id) AS builders,
                COUNT(DISTINCT IF(p.hide_country,NULL,NULLIF(m.country,\'\'))) AS countries
                FROM contributions c JOIN members m ON c.member_id=m.id JOIN preferences p ON p.member_id=m.id
                WHERE c.season_id=? AND c.hidden_at IS NULL',$params)->fetch();
            $recent = $this->query("SELECT r.seq,c.mode,c.source,c.utc_day,
                IF(p.hide_work,'Anonymous',m.display_name) AS author FROM revisions r
                JOIN contributions c ON c.id=r.contribution_id JOIN members m ON m.id=c.member_id
                JOIN preferences p ON p.member_id=m.id WHERE r.season_id=? AND c.hidden_at IS NULL
                ORDER BY r.seq DESC LIMIT 20",$params)->fetchAll();
            return compact('season','stats','recent');
        });
    }
}
