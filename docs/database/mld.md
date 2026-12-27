# OneLine logical model (MLD)

[Conceptual model](mcd.md) · [MySQL implementation](../../database/migrations/001_core.sql)

The 17 entities become 18 relations because the many-to-many mention association needs its own relation. Each row below lists the primary key, references and extra candidate keys. A question mark marks an optional relationship. References use the target primary key unless a column list is shown.

| Relation | Primary key | Foreign keys | Additional unique keys |
| --- | --- | --- | --- |
| members | id | — | github_id |
| preferences | member_id | member_id → members | — |
| sessions | id | member_id → members | token_digest |
| seasons | id | — | number, active_slot |
| contributions | id | member_id → members, season_id → seasons | (member_id, utc_day), (season_id, id) |
| reports | id | reporter_id → members, contribution_id → contributions | — |
| decisions | id | report_id → reports, reviewer_id → members, reverses_id? → decisions | reverses_id |
| revisions | season_id, seq | season_id → seasons, (season_id, contribution_id?) → contributions(season_id, id), decision_id? → decisions | contribution_id, decision_id |
| reactions | member_id, contribution_id | member_id → members, contribution_id → contributions | — |
| badges | id | — | code |
| awards | id | member_id → members, badge_id → badges | (member_id, badge_id) |
| threads | id | season_id → seasons | — |
| posts | id | thread_id → threads, member_id → members | — |
| mentions | post_id, member_id | post_id → posts, member_id → members | — |
| polls | id | season_id → seasons | — |
| choices | poll_id, position | poll_id → polls | (poll_id, label) |
| votes | member_id, poll_id | member_id → members, (poll_id, position) → choices | — |
| notifications | id | recipient_id → members, actor_id? → members, contribution_id? → contributions, post_id? → posts, award_id? → awards | award_id |

## Integrity boundaries

- **Ownership.** Create preferences with the member. Sessions expire independently. Preserve attribution and decision history by disabling members instead of deleting referenced identities.
- **Daily allowance.** Derive the UTC calendar date from the publication time. Season and mode never enter the daily key. Blank practice has no database row.
- **Replay.** A publication revision references its immutable line. A visibility revision references the decision and reaches the line through its report. Exactly one cause is present. Serialize writers on the season, assign the next sequence and commit the event and revision together. Never replay hidden source to public clients.
- **Moderation.** Undo can target only the current effective action on the same report. An unresolved hide on any other report keeps the line hidden. A visibility change updates the line and appends a revision together.
- **Voting.** Lock the poll, check its window and at least two choices, then insert or change the member’s choice. The composite key prevents cross-poll selections.
- **Derived values.** Count distinct authors and compute XP, likes and ranks from visible contributions. Treat hidden_at as a projection of moderation decisions. The initial canvas is version zero.
