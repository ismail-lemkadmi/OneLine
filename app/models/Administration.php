<?php
declare(strict_types=1);

final class Administration
{
    public function __construct(private PDO $db, private int $actor) {}

    private function q(string $sql, array $args=[]): PDOStatement
    {
        $statement=$this->db->prepare($sql);
        $statement->execute($args);
        return $statement;
    }

    private function authorize(bool $adminOnly=false): void
    {
        $role=$this->q('SELECT role FROM members WHERE id=? AND enabled=1 FOR SHARE',[$this->actor])->fetchColumn();
        if ($role!=='admin' && ($adminOnly || $role!=='moderator')) throw new DomainException('Access denied');
    }

    private const REPORTS = " FROM reports r
        JOIN contributions c ON c.id=r.contribution_id
        JOIN members reporter ON reporter.id=r.reporter_id
        JOIN members author ON author.id=c.member_id
        LEFT JOIN decisions d ON d.id=(SELECT MAX(x.id) FROM decisions x WHERE x.report_id=r.id) ";

    public function browse(string $view,string $filter,int $page): array
    {
        $this->authorize($view==='members');
        $like='%'.strtr($filter,['!'=>'!!','%'=>'!%','_'=>'!_']).'%';
        $args=[];
        switch ($view) {
            case 'overview':
                $metrics=$this->q("SELECT
                    (SELECT COUNT(*) FROM members) AS members,
                    (SELECT COUNT(*) FROM members WHERE enabled=0) AS banned,
                    (SELECT COUNT(*) FROM contributions WHERE hidden_at IS NULL) AS visible,
                    (SELECT COUNT(*) FROM contributions WHERE hidden_at IS NOT NULL) AS hidden,
                    (SELECT COUNT(*) FROM contributions WHERE utc_day=UTC_DATE()) AS today,
                    (SELECT COUNT(*) ".self::REPORTS." WHERE d.id IS NULL OR d.action='undo') AS pending,
                    (SELECT COUNT(*) FROM reports) AS reported,
                    (SELECT COUNT(DISTINCT member_id) FROM contributions WHERE utc_day>=UTC_DATE()-INTERVAL 6 DAY) AS builders,
                    (SELECT title FROM seasons WHERE active_slot=1 AND starts_at<=UTC_TIMESTAMP() AND ends_at>UTC_TIMESTAMP()) AS active")->fetch();
                $days=$this->q("SELECT utc_day,COUNT(*) AS total FROM contributions
                    WHERE utc_day>=UTC_DATE()-INTERVAL 6 DAY GROUP BY utc_day ORDER BY utc_day")->fetchAll();
                return compact('metrics','days');
            case 'members':
                $sql="SELECT m.id,m.display_name,m.enabled,m.role,m.joined_at,
                    (SELECT COUNT(*) FROM contributions c WHERE c.member_id=m.id) AS total
                    FROM members m WHERE m.display_name LIKE ? ESCAPE '!' OR CAST(m.id AS CHAR)=?
                    ORDER BY m.id DESC";
                $args=[$like,$filter];
                break;
            case 'seasons':
                $sql="SELECT id,title,number,starts_at,ends_at,status,canvas->>'$.template' AS template,
                    (SELECT COUNT(*) FROM contributions WHERE season_id=seasons.id) AS total
                    FROM seasons ORDER BY number DESC";
                break;
            case 'lines':
                $sql="SELECT c.id,c.source,c.mode,c.utc_day,c.hidden_at,m.display_name AS author,s.title,
                    (SELECT COUNT(*) FROM reports WHERE contribution_id=c.id) AS reports
                    FROM contributions c JOIN members m ON m.id=c.member_id JOIN seasons s ON s.id=c.season_id
                    WHERE c.source LIKE ? ESCAPE '!' OR m.display_name LIKE ? ESCAPE '!' OR CAST(c.id AS CHAR)=?
                    ORDER BY c.id DESC";
                $args=[$like,$like,$filter];
                break;
            case 'open':
            case 'resolved':
                $sql="SELECT r.id,r.contribution_id,r.reason,r.details,r.submitted_at,c.mode,c.source,c.hidden_at,
                    author.display_name AS author,reporter.display_name AS reporter,
                    d.action,d.reason AS decision_reason,d.id AS decision_id,s.title,v.seq,
                    (SELECT prior.source FROM revisions pv JOIN contributions prior ON prior.id=pv.contribution_id
                     WHERE pv.season_id=c.season_id AND pv.seq<v.seq AND prior.hidden_at IS NULL
                     ORDER BY pv.seq DESC LIMIT 1) AS previous".self::REPORTS."
                    JOIN seasons s ON s.id=c.season_id JOIN revisions v ON v.contribution_id=c.id WHERE ".
                    ($view==='open'?"(d.id IS NULL OR d.action='undo') ORDER BY r.id":"d.action IN ('hide','dismiss') ORDER BY d.id DESC");
                break;
            case 'audit':
                $sql="SELECT a.id,a.created_at AS happened,a.event_name AS event,m.display_name AS actor,
                    a.actor_id,a.reason,IF(a.target_member IS NULL,CONCAT('Season #',a.target_season),CONCAT('Member #',a.target_member)) AS target
                    FROM admin_audit a JOIN members m ON m.id=a.actor_id
                    UNION ALL SELECT d.id,d.decided_at,d.action,m.display_name,d.reviewer_id,d.reason,
                    CONCAT('Report #',d.report_id,' · Line #',r.contribution_id)
                    FROM decisions d JOIN members m ON m.id=d.reviewer_id JOIN reports r ON r.id=d.report_id
                    ORDER BY happened DESC,id DESC";
                break;
            default: throw new InvalidArgumentException();
        }
        $rows=$this->q($sql.' LIMIT 21 OFFSET '.(20*$page),$args)->fetchAll();
        $more=count($rows)>20;
        if ($more) array_pop($rows);
        return compact('rows','more','page');
    }

    // Writes run inside the caller's transaction.
    public function memberAction(int $id,string $event,string $reason): void
    {
        $this->authorize(true);
        $target=$this->q('SELECT enabled,role FROM members WHERE id=? FOR UPDATE',[$id])->fetch();
        if (!$target || $id===$this->actor || $target['role']==='admin') throw new DomainException('Protected account');
        $enabled=(bool)$target['enabled'];
        $role=$target['role'];
        if ($event==='ban' && $enabled) $enabled=false;
        elseif ($event==='unban' && !$enabled) $enabled=true;
        elseif ($event==='promote' && $enabled && $role==='member') $role='moderator';
        elseif ($event==='demote' && $enabled && $role==='moderator') $role='member';
        else throw new InvalidArgumentException();
        $this->q('UPDATE members SET enabled=?,role=? WHERE id=?',[(int)$enabled,$role,$id]);
        $this->q('UPDATE sessions SET revoked_at=UTC_TIMESTAMP(6) WHERE member_id=? AND revoked_at IS NULL',[$id]);
        $this->q('INSERT INTO admin_audit(actor_id,event_name,target_member,reason) VALUES(?,?,?,?)',
            [$this->actor,$event,$id,$reason]);
    }

    public function plan(string $title,string $template,int $days,string $reason): void
    {
        $this->authorize(true);
        if (!preg_match('/^[^\x00-\x1f]{1,100}$/uD',$title) || trim($title)==='' ||
            !in_array($template,['blank','city'],true) || $days<1 || $days>365) throw new InvalidArgumentException();
        $number=1+(int)$this->q('SELECT number FROM seasons ORDER BY number DESC LIMIT 1 FOR UPDATE')->fetchColumn();
        $this->q("INSERT INTO seasons(number,title,canvas,starts_at,ends_at,status)
            VALUES(?,?,JSON_OBJECT('template',?),UTC_TIMESTAMP(6),UTC_TIMESTAMP(6)+INTERVAL ? DAY,'planned')",
            [$number,trim($title),$template,$days]);
        $id=(int)$this->db->lastInsertId();
        $this->seasonLog('plan',$id,$reason);
    }

    public function seasonAction(int $id,string $event,string $reason): void
    {
        $this->authorize(true);
        $season=$this->q('SELECT status,TIMESTAMPDIFF(DAY,starts_at,ends_at) AS days FROM seasons WHERE id=? FOR UPDATE',[$id])->fetch();
        if (!$season) throw new InvalidArgumentException();
        if ($event==='launch' && $season['status']==='planned') {
            if ($this->q('SELECT id FROM seasons WHERE active_slot=1 FOR UPDATE')->fetchColumn()) {
                throw new LogicException('Archive the previous season first');
            }
            $this->q("UPDATE seasons SET status='active',starts_at=UTC_TIMESTAMP(6),
                ends_at=UTC_TIMESTAMP(6)+INTERVAL ? DAY WHERE id=?",[$season['days'],$id]);
            foreach (['discussion'=>'What should we build next?', 'ideas'=>'Pitch a season'] as $category=>$title) {
                $this->q('INSERT INTO threads(season_id,category,title) VALUES(?,?,?)',[$id,$category,$title]);
            }
        } elseif ($event==='archive' && $season['status']==='active') {
            $this->q("UPDATE seasons SET status='archived',ends_at=GREATEST(starts_at+INTERVAL 1 MICROSECOND,
                LEAST(ends_at,UTC_TIMESTAMP(6))) WHERE id=?",[$id]);
        } else throw new InvalidArgumentException();
        $this->seasonLog($event,$id,$reason);
    }

    private function seasonLog(string $event,int $id,string $reason): void
    {
        $this->q('INSERT INTO admin_audit(actor_id,event_name,target_season,reason) VALUES(?,?,?,?)',
            [$this->actor,$event,$id,$reason]);
    }

    public function report(int $id,string $reason,string $details): void
    {
        $line=$this->q('SELECT member_id FROM contributions WHERE id=? AND hidden_at IS NULL FOR UPDATE',[$id])->fetchColumn();
        if (!$line || $line===$this->actor || !preg_match('/^.{1,120}$/uD',$reason)
            || !preg_match('/^.{0,500}$/usD',$details)) throw new InvalidArgumentException();
        if ($this->q('SELECT id FROM reports WHERE reporter_id=? AND contribution_id=? FOR UPDATE',
            [$this->actor,$id])->fetchColumn()) throw new LogicException('Already reported');
        $this->q('INSERT INTO reports(contribution_id,reporter_id,reason,details) VALUES(?,?,?,?)',
            [$id,$this->actor,$reason,$details]);
    }
}
