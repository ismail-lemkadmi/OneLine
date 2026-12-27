<?php
declare(strict_types=1);

final class Progress
{
    public static function metrics(PDO $db, int $id): array
    {
        $q = $db->prepare('SELECT COUNT(*) AS total,COUNT(DISTINCT season_id) AS seasons,
            COALESCE(SUM((SELECT COUNT(*) FROM reactions r WHERE r.contribution_id=c.id)),0) AS likes
            FROM contributions c WHERE member_id=? AND hidden_at IS NULL');
        $q->execute([$id]);
        $counts = $q->fetch();
        $q = $db->prepare('SELECT DATEDIFF(UTC_DATE(),utc_day) FROM contributions
            WHERE member_id=? AND hidden_at IS NULL ORDER BY utc_day DESC');
        $q->execute([$id]);
        $streak = 0;
        $previous = null;
        foreach ($q->fetchAll(PDO::FETCH_COLUMN) as $days) {
            if ($previous===null ? $days>1 : $days!==$previous+1) break;
            $previous = $days;
            $streak++;
        }
        $lines = (int)$counts['total'];
        return ['lines'=>$lines,'likes'=>(int)$counts['likes'],'streak'=>$streak,
            'seasons'=>(int)$counts['seasons'],'xp'=>$lines*10,'level'=>1+intdiv($lines,10)];
    }

    // Run within the transaction that changed the member's metrics.
    public static function unlock(PDO $db, int $id, bool $publication=false): void
    {
        $metrics = self::metrics($db,$id);
        if ($publication) {
            if ($metrics['lines']>0 && $metrics['lines']%10===0) {
                $db->prepare("INSERT INTO notifications(recipient_id,kind) VALUES (?,'level')")->execute([$id]);
            }
            $db->prepare("UPDATE notifications SET read_at=UTC_TIMESTAMP(6)
                WHERE recipient_id=? AND kind='reminder' AND read_at IS NULL")->execute([$id]);
        }
        $badges = $db->query('SELECT id,metric,target FROM badges')->fetchAll();
        foreach ($badges as $badge) {
            if (($metrics[$badge['metric']] ?? 0) < $badge['target']) continue;
            $award = $db->prepare('INSERT INTO awards(member_id,badge_id) VALUES (?,?)
                ON DUPLICATE KEY UPDATE id=awards.id');
            $award->execute([$id,$badge['id']]);
            if ($award->rowCount()===1) {
                $awardId = $db->lastInsertId();
                $db->prepare("INSERT INTO notifications(recipient_id,kind,award_id) VALUES (?,'award',?)")
                    ->execute([$id,$awardId]);
            }
        }
    }
}
