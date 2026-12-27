<?php
declare(strict_types=1);

require_once __DIR__.'/SeasonStore.php';

final class Features
{
    public function __construct(private PDO $db, private ?int $viewer) {}

    private function query(string $sql, array $values=[]): PDOStatement
    {
        $q = $this->db->prepare($sql);
        $q->execute($values);
        return $q;
    }

    public function member(): int
    {
        return $this->viewer ?? throw new DomainException('Sign in first');
    }

    public function profile(): array
    {
        $id = $this->member();
        $metrics = Progress::metrics($this->db,$id);
        $badges = $this->query('SELECT b.code,b.title,b.description,b.target,b.metric,a.unlocked_at
            FROM badges b LEFT JOIN awards a ON a.badge_id=b.id AND a.member_id=? ORDER BY b.id',[$id])->fetchAll();
        $work = $this->query('SELECT c.id,c.mode,c.source,c.utc_day,s.title,c.season_id
            FROM contributions c JOIN seasons s ON s.id=c.season_id
            WHERE c.member_id=? AND c.hidden_at IS NULL ORDER BY c.utc_day DESC LIMIT 5',[$id])->fetchAll();
        return compact('metrics','badges','work');
    }

    public function seasons(): array
    {
        return $this->query("SELECT s.id,s.number,s.title,s.status,s.starts_at,s.ends_at,
            JSON_UNQUOTE(JSON_EXTRACT(s.canvas,'$.template')) AS template,
            COUNT(c.id) AS total,COUNT(DISTINCT c.member_id) AS builders,
            COUNT(DISTINCT IF(p.hide_country,NULL,NULLIF(m.country,''))) AS countries
            FROM seasons s LEFT JOIN contributions c ON c.season_id=s.id AND c.hidden_at IS NULL
            LEFT JOIN members m ON m.id=c.member_id LEFT JOIN preferences p ON p.member_id=m.id
            WHERE s.status='archived' OR (s.active_slot=1 AND UTC_TIMESTAMP(6)>=s.starts_at AND UTC_TIMESTAMP(6)<s.ends_at)
            GROUP BY s.id ORDER BY s.number DESC")->fetchAll();
    }

    public function history(int $season): array
    {
        $seasons = $this->seasons();
        $current = null;
        foreach ($seasons as $s) {
            if ($season === (int)$s['id'] || !$season && $s['status']==='active') $current=$s;
        }
        if (!$season && !$current) $current = $seasons[0] ?? null;
        if (!$current) return ['seasons'=>$seasons,'season'=>null,'lines'=>[]];
        $current['canvas']=['template'=>$current['template']];
        $lines = $this->query("SELECT r.seq,c.id,c.mode,c.source,c.utc_day,
            IF(p.hide_work,'Anonymous',m.display_name) AS author,
            c.member_id=? AS mine,
            (SELECT COUNT(*) FROM reactions WHERE contribution_id=c.id) AS likes,
            EXISTS(SELECT 1 FROM reactions WHERE contribution_id=c.id AND member_id=?) AS liked
            FROM revisions r JOIN contributions c ON r.contribution_id=c.id
            JOIN members m ON m.id=c.member_id JOIN preferences p ON p.member_id=m.id
            WHERE r.season_id=? AND c.hidden_at IS NULL ORDER BY r.seq",
            [$this->viewer ?? 0,$this->viewer ?? 0,$current['id']])->fetchAll();
        return ['seasons'=>$seasons,'season'=>$current,'lines'=>$lines];
    }

    public function rankings(int $season, string $filter): array
    {
        $country = $this->viewer ? $this->query('SELECT country FROM members WHERE id=?',[$this->viewer])->fetchColumn() : null;
        $params = [$this->viewer ?? 0];
        $where = "s.active_slot=1 AND UTC_TIMESTAMP(6)>=s.starts_at AND UTC_TIMESTAMP(6)<s.ends_at";
        if ($season) {
            $where = "s.id=? AND s.status IN ('active','archived')";
            $params[]=$season;
        }
        if ($filter==='country') {
            $where .= ' AND p.hide_country=0 AND m.country=?';
            $params[]=$country;
        } elseif ($filter==='week') {
            $where .= ' AND c.utc_day>=DATE_SUB(UTC_DATE(),INTERVAL WEEKDAY(UTC_DATE()) DAY)';
        }
        $rows=$this->query("SELECT m.display_name AS name,IF(p.hide_country,NULL,m.country) AS country,
            m.id=? AS mine,COUNT(*)*10 AS xp
            FROM contributions c JOIN seasons s ON s.id=c.season_id JOIN members m ON c.member_id=m.id
            JOIN preferences p ON p.member_id=m.id
            WHERE $where AND c.hidden_at IS NULL AND m.enabled=1 AND p.hide_work=0
            GROUP BY m.id,p.hide_country ORDER BY xp DESC,m.id",$params)->fetchAll();
        return compact('rows','country');
    }

    public function community(): array
    {
        $season=$this->query('SELECT id,title FROM seasons WHERE active_slot=1 AND UTC_TIMESTAMP(6)>=starts_at
            AND UTC_TIMESTAMP(6)<ends_at')->fetch();
        if (!$season) return ['season'=>null];
        $threads=$this->query("SELECT id,category,title FROM threads WHERE season_id=? ORDER BY id",[$season['id']])->fetchAll();
        foreach ($threads as &$thread) {
            $thread['posts']=$this->query("SELECT t.id,t.body,t.member_id,t.published_at,m.display_name AS name
                FROM posts t JOIN members m ON m.id=t.member_id WHERE t.thread_id=? ORDER BY t.id",[$thread['id']])->fetchAll();
        }
        unset($thread);
        $polls=$this->query("SELECT id,question,closes_at,UTC_TIMESTAMP(6)<closes_at AS open
            FROM polls WHERE season_id=? AND opens_at<=UTC_TIMESTAMP(6) ORDER BY id DESC",[$season['id']])->fetchAll();
        foreach ($polls as &$poll) {
            $poll['choices']=$this->query("SELECT c.position,c.label,COUNT(v.member_id) AS votes,
                COALESCE(MAX(v.member_id=?),0) AS mine FROM choices c LEFT JOIN votes v
                ON v.poll_id=c.poll_id AND v.position=c.position WHERE c.poll_id=?
                GROUP BY c.position,c.label ORDER BY c.position",[$this->viewer ?? 0,$poll['id']])->fetchAll();
        }
        unset($poll);
        return compact('season','threads','polls');
    }

    public function syncProgress(): void
    {
        $id=$this->member();
        $this->query('SELECT id FROM members WHERE id=? FOR UPDATE',[$id]);
        Progress::unlock($this->db,$id);
        $this->query("INSERT INTO notifications(recipient_id,kind)
            SELECT ?,'reminder' FROM seasons WHERE active_slot=1
            AND starts_at<=UTC_TIMESTAMP(6) AND UTC_TIMESTAMP(6)<ends_at
            AND NOT EXISTS(SELECT 1 FROM contributions WHERE member_id=? AND utc_day=UTC_DATE())
            AND NOT EXISTS(SELECT 1 FROM notifications WHERE recipient_id=? AND kind='reminder'
                AND created_at>=UTC_DATE())",[$id,$id,$id]);
    }

    public function notifications(): array
    {
        return $this->query("SELECT n.id,n.kind,n.created_at,n.read_at,m.display_name AS actor,
            n.contribution_id,c.season_id,n.post_id,t.thread_id,b.title AS badge
            FROM notifications n LEFT JOIN members m ON m.id=n.actor_id
            LEFT JOIN contributions c ON c.id=n.contribution_id LEFT JOIN posts t ON t.id=n.post_id
            LEFT JOIN awards a ON a.id=n.award_id LEFT JOIN badges b ON b.id=a.badge_id
            WHERE n.recipient_id=? AND c.hidden_at IS NULL ORDER BY n.id DESC",[$this->member()])->fetchAll();
    }

    public function markRead(?int $id): void
    {
        $this->query('UPDATE notifications SET read_at=UTC_TIMESTAMP(6) WHERE recipient_id=? AND read_at IS NULL
            AND (? IS NULL OR id=?)',[$this->member(),$id,$id]);
    }

    public function react(int $line, bool $like): void
    {
        $user=$this->member();
        $owner=$this->query('SELECT member_id FROM contributions WHERE id=? AND hidden_at IS NULL FOR UPDATE',[$line])->fetchColumn();
        if (!$owner || $owner===$user) throw new InvalidArgumentException();
        if (!$like) {
            $this->query('DELETE FROM reactions WHERE member_id=? AND contribution_id=?',[$user,$line]);
            return;
        }
        $this->query('INSERT INTO reactions(member_id,contribution_id) VALUES(?,?)
            ON DUPLICATE KEY UPDATE member_id=reactions.member_id',[$user,$line]);
        $this->query("INSERT INTO notifications(recipient_id,actor_id,kind,contribution_id)
            SELECT member_id,?,'like',? FROM preferences WHERE member_id=? AND mute_likes=0
            AND NOT EXISTS(SELECT 1 FROM notifications WHERE actor_id=? AND contribution_id=? AND kind='like')",
            [$user,$line,$owner,$user,$line]);
        Progress::unlock($this->db,(int)$owner);
    }

    public function post(int $thread, string $body): void
    {
        $user=$this->member();
        $body=trim($body);
        if (!preg_match('/^[^\x00-\x1f]{1,240}$/uD',$body) || !preg_match('/\S/u',$body)) {
            throw new InvalidArgumentException();
        }
        $valid=$this->query("SELECT t.id FROM threads t JOIN seasons s ON t.season_id=s.id
            WHERE t.id=? AND s.active_slot=1 AND s.starts_at<=UTC_TIMESTAMP(6) AND UTC_TIMESTAMP(6)<s.ends_at
            FOR SHARE",[$thread])->fetchColumn();
        if (!$valid) throw new InvalidArgumentException();
        $this->query('INSERT INTO posts(thread_id,member_id,body) VALUES(?,?,?)',[$thread,$user,$body]);
        $post=(int)$this->db->lastInsertId();
        preg_match_all('/(?:^|\s)@([\pL\d_-]{1,24})(?![\pL\d_-])/u',$body,$matches);
        foreach (array_unique($matches[1]) as $handle) {
            // Numeric IDs disambiguate repeated display names.
            $field=preg_match('/^[0-9]+$/D',$handle) ? 'id' : 'display_name';
            $ids=$this->query("SELECT id FROM members WHERE enabled=1 AND $field=? LIMIT 2",[$handle])->fetchAll(PDO::FETCH_COLUMN);
            if (count($ids)!==1 || $ids[0]===$user) continue;
            $added=$this->query('INSERT INTO mentions(post_id,member_id) VALUES(?,?)
                ON DUPLICATE KEY UPDATE post_id=mentions.post_id',[$post,$ids[0]]);
            if ($added->rowCount()) {
                $this->query("INSERT INTO notifications(recipient_id,actor_id,kind,post_id)
                    SELECT member_id,?,'mention',? FROM preferences WHERE member_id=? AND mute_mentions=0",
                    [$user,$post,$ids[0]]);
            }
        }
    }
}
