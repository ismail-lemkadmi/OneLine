# OneLine · Conceptual data model (MCD)

[Roadmap](../roadmap.md) · [Design atlas](../design/OneLine-Design.pdf)

OneLine lets each member publish one line per UTC day to a shared seasonal website. This model describes the information the server will need. The current frontend keeps demo data in the browser.

Read each diagram from both ends. A double bar means exactly one, a circle with a bar means zero or one, and a circle with a fork means zero or many. Repeated names refer to the same entity across diagrams. For example, a member may publish many contributions over time, and each contribution has exactly one author.

## 1. Accounts and preferences

```mermaid
erDiagram
    MEMBER ||--|| PREFERENCES : configures
    MEMBER ||--o{ SESSION : starts
    MEMBER ||--o{ NOTIFICATION : receives
    MEMBER o|--o{ NOTIFICATION : triggers
```

| Entity | Identity and information |
| --- | --- |
| MEMBER | Stable member identifier, unique GitHub account identifier, display name, optional country, experience and bio, role, status, join time and onboarding completion time |
| PREFERENCES | One set per member, including theme, editor font size, country and recent work visibility, like and mention alerts |
| SESSION | Session identifier, creation, expiry and optional revocation times |
| NOTIFICATION | Notification identifier, kind, creation time, optional read time and destination |

Members may change their names without losing attribution. Create default preferences on registration. A notification has one recipient and at most one triggering member. Daily reminders and level changes have no triggering member. A like points to its contribution, a mention to its post and a badge alert to its award. Muting a category suppresses future alerts in that category.

### Notification destinations

```mermaid
erDiagram
    CONTRIBUTION o|--o{ NOTIFICATION : anchors
    POST o|--o{ NOTIFICATION : anchors
    AWARD o|--o| NOTIFICATION : announces
```

A notification references at most one of these three destinations. Reminders open the playground and level changes open the recipient’s profile.

## 2. Daily line, history and museum

```mermaid
erDiagram
    MEMBER ||--o{ CONTRIBUTION : publishes
    SEASON ||--o{ CONTRIBUTION : collects
    SEASON ||--o{ REVISION : orders
    CONTRIBUTION o|--|| REVISION : introduces
```

| Entity | Identity and information |
| --- | --- |
| SEASON | Unique season number, title, initial canvas, opening and closing instants, lifecycle state |
| CONTRIBUTION | Contribution identifier, mode (HTML, CSS or Actions), source line, publication instant and UTC publication day |
| REVISION | Season and sequence number, creation instant, change kind and replay data |

- At most one season accepts new lines at a time. Its opening instant is inclusive and its closing instant exclusive. Season length comes from these dates.
- A published contribution contains one nonblank line of up to 200 characters. The server validates the mode and supported syntax. Private preview, blank practice and rejected submissions consume no daily allowance.
- The pair **member and UTC publication day** must be unique across all seasons and modes. The server determines the day. Simultaneous requests for the same allowance can produce only one success.
- Publication creates the contribution and exactly one initial revision together. Both belong to the same season. A failure leaves neither record. Revision numbers are unique and increase within a season.
- The initial canvas represents version zero. Every subsequent revision has exactly one cause, either a publication or a visibility change from moderation (section 5). Replay applies changes in sequence. Hidden content stays out of public views, including archived replays.
- Museum entries are archived seasons. The current preview, activity feed and history are views of the same revision stream. Practice examples and the documentation remain static.

## 3. Appreciation and progression

```mermaid
erDiagram
    MEMBER ||--o{ REACTION : gives
    CONTRIBUTION ||--o{ REACTION : receives
    MEMBER ||--o{ AWARD : earns
    BADGE ||--o{ AWARD : defines
```

| Entity | Identity and information |
| --- | --- |
| REACTION | One like per member and contribution, with creation time |
| BADGE | Unique badge code, title, description, qualifying metric and target |
| AWARD | One award per member and badge, with unlock time |

Compute lines, distinct builders, countries, likes received, streaks and badge progress from activity. Count a streak by consecutive UTC publication days. Never use the demo totals as starting balances.

Proposed scoring for the first release follows the demo increment of 10 XP per visible contribution. Filter by season, country or UTC week for rankings. Recalculate eligibility when visibility changes. Level thresholds still need a product decision. Previously earned badges stay in the member’s history.

## 4. Community and polls

```mermaid
erDiagram
    SEASON ||--o{ THREAD : hosts
    THREAD ||--o{ POST : contains
    MEMBER ||--o{ POST : writes
    POST }o--o{ MEMBER : mentions
```

```mermaid
erDiagram
    SEASON ||--o{ POLL : hosts
    POLL ||--|{ CHOICE : offers
    CHOICE ||--o{ VOTE : receives
    MEMBER ||--o{ VOTE : casts
```

| Entity | Identity and information |
| --- | --- |
| THREAD | Thread identifier, category (season discussion or ideas), title and opening time |
| POST | Post identifier, message and publication time. Each reply belongs to one thread |
| POLL | Poll identifier, question, opening and closing instants |
| CHOICE | Choice identifier, label and position within its poll |
| VOTE | One selection per member and poll, with last selection time |

Each mention identifies a member once per post. A poll must have at least two choices before opening. A vote selects a choice belonging to that poll. Changing a selection before closing replaces the previous vote. Counts and percentages come from current selections.

## 5. Moderation and audit trail

```mermaid
erDiagram
    MEMBER ||--o{ REPORT : submits
    CONTRIBUTION ||--o{ REPORT : concerns
    REPORT ||--o{ DECISION : records
    MEMBER ||--o{ DECISION : reviews
    DECISION o|--o| DECISION : reverses
    DECISION o|--o| REVISION : produces
```

| Entity | Identity and information |
| --- | --- |
| REPORT | Report identifier, reason, details and submission time |
| DECISION | Decision identifier, action (dismiss, hide or undo), reason, time and optional reference to the decision reversed |

Only an authorized moderator can decide a report. A new report is open. Dismiss and hide resolve it. Undo reopens it and preserves the previous decision. An undo targets the latest effective decision on that report.

Visibility depends on all effective hides for the contribution. Hiding or restoring a visible state creates exactly one revision in the affected season, even for an archived season. Dismissals and actions that leave visibility unchanged create none. The report, reviewer, author and original line remain traceable. Hiding a line never refunds the daily allowance.

## Checks for the logical model and database

| Scenario | Expected result |
| --- | --- |
| Two tabs publish different modes for one member at the same instant | One contribution and one publication revision |
| Two members publish in the same season simultaneously | Both succeed with distinct revision numbers |
| Same member publishes at 23:59:59 UTC and 00:00:00 UTC | Both succeed if the season is open |
| Season changes at noon after a member has published | The next allowance still starts at midnight UTC |
| A preview, invalid line or failed revision write is followed by a valid line | Only the valid publication counts |
| A member changes a vote twice or repeats a like | One current vote for the poll and at most one like for the line |
| Two reports hide the same line and one hide is undone | The line stays hidden until the remaining hide is reversed |
| An archived season is opened from the museum | Replay is available and new submissions are refused |

Next, translate these identities, associations and rules into the logical model (MLD). Record which guarantees belong in MySQL constraints and which require transactional application logic.
