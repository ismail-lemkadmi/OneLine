# OneLine roadmap

- [x] 01. Define the shared website and daily contribution model.
- [x] 02. Design desktop and mobile screens and the brand kit.
- [x] 03. Organize the GitHub repository.
- [x] 04. Build the responsive frontend.
- [x] 05. Model users, seasons, contributions and revisions.
- [x] 06. Connect the PHP season API to MySQL and show published lines on the homepage.
- [x] 07. Implement [GitHub sign-in and account sessions](authentication.md).
  - [x] Configure OAuth credentials on the target server and verify a live GitHub login.
- [x] 08. Build the [shared Playground](playground.md) with private previews and one published line per user per UTC day.
- [x] 09. Stream [real-time updates](realtime.md) with automatic recovery and polling fallback.
- [x] 10. Connect [profiles, history, museum, leaderboard, community, achievements, notifications and settings](features.md).
- [x] 11. Connect [staff administration and moderation](admin.md) with audit history.
- [x] 12. Review isolation, permissions, accessibility and [end-to-end behavior](security.md).
- [x] 13. Deploy and verify the [live release](https://oneline-production-c181a17d.up.railway.app) with GitHub sign-in and MySQL.
- [x] 14. Publish a [public invitation and launch kit](launch/README.md) for the first contributors.
  - [ ] Share with a chosen community and measure participation after one week.
- [ ] 15. Prioritize improvements from feedback.

## Frontend tasks

Use the [atlas](design/OneLine-Design.pdf) screen numbers for comparisons.

- [x] Start with typography, color variables, shared navigation and Home (01).
- [x] Build sign-in, onboarding and dashboard (02–04).
- [x] Build both Playground states with sample content (05–06).
- [x] Build history, museum and season detail (07–09).
- [x] Build leaderboard, community, profile and achievements (10–13).
- [x] Build notifications, settings, documentation and moderation (14–17).

Check keyboard navigation, visible focus, asset loading and horizontal overflow at 360 px and 1040 px for each page.

## Database tasks

- [x] Define the [conceptual data model (MCD)](database/mcd.md) and business rules.
- [x] Translate the model into [relations and keys (MLD)](database/mld.md).
- [x] Choose [MySQL column types, constraints and indexes](../database/migrations/001_core.sql).
- [x] Create migrations and [development seeds](../database/seeds/development.sql).
- [x] Test relationships, daily limits, concurrent writes and moderation replay.
