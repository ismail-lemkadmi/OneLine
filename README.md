# OneLine
A collaborative coding platform where developers from around the world build one website together, one line of code per day.

## Project status

The responsive Home page includes a local HTML preview and simulated season activity. Authentication, publishing and live collaboration are planned.

[Browse the design atlas](docs/design/OneLine-Design.pdf) · [Download the offline design kit](docs/design/OneLine-Design-Kit.zip)

Extract the kit and open `OneLine/index.html` to compare desktop and mobile screens. The mockups use sample data.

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

With PHP installed, run the following command from the repository root.

```sh
php -S 127.0.0.1:8000 -t public
```

Open [OneLine](http://127.0.0.1:8000/) and choose **Start coding**. Try `<strong>Hello</strong>` to preview a line locally.

## Workflow

Keep each commit focused on one completed task. Check the change locally before pushing. For UI work, compare desktop and mobile layouts with the design atlas.
