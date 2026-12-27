# OneLine Playground

Start the [PHP server with MySQL](../database/README.md). Open [Playground](http://127.0.0.1:8000/#playground). Guests can edit privately. Public submission requires a [signed-in account](authentication.md). Opening index.html directly runs an independent offline demo.

## Try a line

| Mode | Example | Effect |
| --- | --- | --- |
| HTML | `<p>Meet me at the café</p>` | Appends a note to the scrollable sign in the center |
| CSS | `color: #3344ff;` | Changes the shared sign's text color |
| Actions | `add("star", 2, 8)` | Places a star near the upper left |

Choose **See original** to hide your draft and **See my line** to restore it. Mobile switches the preview width. Blank practice starts with an empty scene. **Try in season** transfers the draft without publishing. Only **Publish my line** sends the line to MySQL.

The editor accepts one line up to 200 characters. HTML supports one h1, p, strong, em or display-only button with plain text. CSS supports one six-digit hex color or background-color, or a font-size from 12px through 48px. Actions accept palm, cat, lamp and star on an integer grid from 0 to 10. The origin is at the lower left. Tap the scene to set coordinates or type them. Raw markup, arbitrary style sheets and JavaScript never run.

## How the scene is built

GET /api.php?view=canvas returns the open season, server clock, latest revision and visible contributions in publication order. The shared site uses the full snapshot independently of the twenty-line activity feed. The renderer appends notes, uses the last value of each supported style and shows the latest object at each coordinate. Hiding a line removes its effect on the next refresh. A restored line resumes its original position.

The editor attaches a private layer locally. Signing in from the editor keeps a pending draft in the same browser tab for review. A preview never creates a database row.

The browser submits the season ID and the revision it previewed as base. The server checks the revision under the season lock. A stale request returns 409 with stale set to true. The editor reloads the shared scene and retains the typed line for another review. A daily duplicate returns 409 without the stale flag. The allowance resets at midnight UTC. The database enforces the limit across modes and seasons.

Open [Shared site](http://127.0.0.1:8000/#watch) and select Refresh to pull new contributions. Automatic streaming is scheduled for the real-time milestone.

## Check the flow

Run the [database checks](../database/README.md) and the following additional suite with another empty test database, PHP, Python Playwright and Chromium.

```sh
DB_NAME=oneline_playground_test python tests/playground.py
```

The suite provisions two short-lived sessions, opens independent desktop and mobile contexts, checks that drafts stay private, publishes a line, retries a stale preview and verifies the merged scene and daily limit after reload.
