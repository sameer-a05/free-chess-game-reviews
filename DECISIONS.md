# Implementation decisions

- Save two archives per checkpoint because both GitHub GraphQL and REST refused repository creation for this integration.

- Run the extension tests with Playwright Chromium in an isolated persistent profile. Use intercepted site routes to exercise SPA navigation without involving any live board.
- Keep three verbatim game records from the January 2024 Hikaru monthly archive as a compact fixture. The public game URL has a numeric ID while the Link header can use a UUID.
- Require a decisive or drawn PGN result or a terminal board. Unfinished scoresheets cannot enter analysis.
