# Profiles, seasons and community

Run the [PHP and MySQL setup](../database/README.md). Configure [GitHub sign-in](authentication.md) for personal screens and writes. Opening index.html from disk keeps the separate offline demo.

## Existing database

Fresh installations include the badge catalog. For an existing schema, apply [002_badges.sql](../database/migrations/002_badges.sql) once in the selected OneLine database. Existing badge codes are preserved. Do not rerun the development seed on a populated database.

## What is stored

| Screen | Data and behavior |
| --- | --- |
| Dashboard and profile | Server identity, visible work, active canvas, author statistics, streak and XP |
| History | Select a season, filter lines by mode, inspect the visible canvas through a revision, load code into Playground, like or unlike another author’s line |
| Museum | Browse current and archived seasons and replay visible contributions in order. The slider selects an exact line count |
| Leaderboard | Active season XP, same-country filter for members with a country, current week starting Monday UTC. Ties use member ID |
| Community | Open season threads, post messages, select an author to mention them, vote and change choices while voting is open |
| Achievements | Earn permanent badges for lines, seasons, consecutive days and received likes. An award is recorded once |
| Notifications | Filter unread alerts and mentions, open a related item, mark one or all read. Includes likes, mentions, badges, levels and daily availability |
| Settings | Update profile details, editor font, theme, country and work visibility, like and mention preferences |

Each visible line earns 10 XP. Level 1 starts at 0 XP and each 100 XP adds a level. The profile covers all seasons. A streak includes consecutive visible publication dates ending today or yesterday UTC. Hiding work removes the member from public rankings and anonymizes their contributions. It does not remove their lines from the shared site. Country privacy removes the country from rankings and country counts.

On a signed-in page load the server checks badge eligibility and creates at most one reminder per UTC day while a season is open and an allowance remains. Publishing marks reminders read. Alert preferences affect new events. These are in-app messages. No email or phone delivery is configured.

## API and testing

GET /features.php?view=history supports an optional season ID. Museum, leaderboard and community are public. Profile and notifications require an onboarded session. POST actions use the same origin checks as the browser editor and always derive the member from the cookie. Votes use /api.php. Mentions accept a unique display name without spaces or a numeric member ID after @. Selecting a post author inserts the numeric form.

Use the [test prerequisites](../database/README.md) and two different empty databases. The browser suite provisions temporary test sessions for two identities and includes a guest. It requires no provider credentials.

```sh
DB_NAME=oneline_features_test php tests/features.php
DB_NAME=oneline_features_browser_test python tests/features.py
```

These pages fetch fresh state on navigation and after their own writes. Automatic updates remain scoped to [the live views](realtime.md). Members can report lines from History for [staff review](admin.md).
