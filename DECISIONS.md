# Implementation decisions

- Save two archives per checkpoint because both GitHub GraphQL and REST refused repository creation for this integration.

- Run the extension tests with Playwright Chromium in an isolated persistent profile. Use intercepted site routes to exercise SPA navigation without involving any live board.
