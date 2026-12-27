# OneLine
A collaborative coding platform where developers from around the world build one website together, one line of code per day.

[Open OneLine](https://oneline-production-c181a17d.up.railway.app) · [Deployment guide](docs/deployment.md)

## Join Pixel City

[Try your first line](https://oneline-production-c181a17d.up.railway.app/#playground) in **Actions** with `add("star", 5, 8)`. Pick an empty spot, preview the change and sign in with GitHub to publish it. You get one line per UTC day.

[Invite a friend](docs/launch/README.md) · [See the shared city](https://oneline-production-c181a17d.up.railway.app/#watch)

## Project status

The frontend includes a [shared Playground](docs/playground.md) with private previews, a daily editor and a public season canvas. The PHP API serves MySQL season data on Home and Published lines. It supports publication, voting and moderation for existing sessions. [Configure GitHub sign-in](docs/authentication.md) to enable onboarding, account sessions and authenticated publication. Home, Playground, Shared site and Published lines support [real-time updates](docs/realtime.md). The [community and profile features](docs/features.md) use MySQL for progress, settings, archived sites, posts, notifications and rankings. Offline practice is separate.

[Set up MySQL and PHP, load demo data and run the tests](database/README.md)

[Browse the design atlas](docs/design/OneLine-Design.pdf) · [Download the offline design kit](docs/design/OneLine-Design-Kit.zip)

Extract the kit and open `OneLine/index.html` to compare desktop and mobile screens. The mockups use sample data.

[Admin setup and access](docs/admin.md)

[Security checks and database upgrade](docs/security.md)

## Repository guide

| Path | Purpose |
| --- | --- |
| public/ | Web root with brand assets, fonts, CSS and JavaScript |
| app/views/ | PHP page templates and shared components |
| app/controllers/ | Request handling |
| app/models/ | Data access |
| database/ | Migrations and development seed data |
| tests/ | Automated checks |
| docs/ | Design files and [implementation roadmap](docs/roadmap.md) |

## Local preview

After database setup, run the following command from the repository root.

```sh
php -S 127.0.0.1:8000 -t public
```

Open [OneLine](http://127.0.0.1:8000/) and choose **Start coding**. Choose HTML and try `<strong>Hello</strong>` to preview a line locally.

Use the menu to explore all screens. Choose Sign in to try onboarding. Open Moderation to review sample reports. The demo is also usable by opening public/index.html directly. Local persistence can vary for file URLs.

## Frontend checks

With Python and Playwright installed, run `python -m playwright install chromium` and then `python tests/frontend.py` from the repository root. The suite uses an isolated browser session. Set CHROMIUM_PATH to select a local Chromium executable.

## Workflow

Keep each commit focused on one completed task. Check the change locally before pushing. For UI work, compare desktop and mobile layouts with the design atlas.
