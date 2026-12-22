# Publish Free Chess Review on the Chrome Web Store

**Start with Unlisted for friends.** Anyone with the link can install it, and Chrome handles updates. Choose Private with trusted testers if you need to limit access by account. Choose Public when you want the extension to appear in search. Google [reviews all three options](https://developer.chrome.com/docs/webstore/cws-dashboard-distribution).

## First submission

1. Enable Google 2-Step Verification on an account you plan to keep. [Register as a developer](https://developer.chrome.com/docs/webstore/register), pay the one-time registration fee and complete the publisher, verification and contact fields.
2. Download the [1.3.0 submission kit](https://github.com/sameer-a05/free-chess-game-reviews/raw/9f518de644f431ea2fa35a3458c5ba524ac31911/free-chess-review-1.3.0-store-assets.zip) and extract it once. In the [Developer Dashboard](https://chrome.google.com/webstore/devconsole/), choose **Add new item** and upload only the enclosed **UPLOAD-1.3.0.zip**. Leave this inner ZIP compressed. It contains `manifest.json` at the root.
3. In **Store listing**, paste the description from `Description.txt`. Add the language, category, support contact, icon and screenshots from the kit.
4. Complete **Privacy practices** using the [disclosures below](#dashboard-disclosures). Check the answers against the extension and enter the public privacy policy link. Add the [test instructions](#test-instructions) to help Google reproduce a review without an account.
5. Set **Distribution** to free, select your regions and choose visibility. Choose **Submit for Review**. To control the launch date, deselect automatic publishing and publish manually within [Google’s stated window](https://developer.chrome.com/docs/webstore/publish).
6. Once published, open the listing and test **Add to Chrome** in a fresh profile. For an unlisted test, give friends the listing URL. To launch publicly, change **Distribution** on the same item to **Public**, submit the change and publish when approved.

**Package check** — The [kit checksum](https://github.com/sameer-a05/free-chess-game-reviews/blob/9f518de644f431ea2fa35a3458c5ba524ac31911/SHA256SUMS.txt) covers the download. The enclosed extension ZIP has SHA-256 `0b5421ba49db93a1418447ad2c1ae968ad8d0dc39f170fe182903389c40c499e`. It uses the same version, permissions, scripts and engine as the original 1.3.0 test ZIP. A clean build picked up the current opening data attribution in `THIRD_PARTY.md`.

**Moving your own installation** — Disable your unpacked copy before installing from the store. It can have a different extension ID, so save your username again. Chrome keeps reviews and settings separate by ID. Keep the old copy disabled for access to its history. Removing it erases its local data.

## Future releases

1. Increase the extension version, for example from 1.3.0 to 1.3.1. Follow the [build and verification instructions](../README.md#build-and-verify), test the new ZIP, and retain a public link to the matching source and [third-party notices](../THIRD_PARTY.md). The [1.3.0 source](https://github.com/sameer-a05/free-chess-game-reviews/tree/09a0a03f448a27333cc32eafd3825df7cbcd68c0) is pinned for this build.
2. Open the **same item** in the dashboard, choose **Package → Upload New Package**, update the listing and disclosures as needed, then [submit for review and publish](https://developer.chrome.com/docs/webstore/update). GitHub pushes alone do not update the store.
3. [Chrome checks for updates](https://developer.chrome.com/docs/extensions/develop/concepts/extensions-update-lifecycle) at startup and every few hours. Close active review tabs to let an update finish. For a manual check, enable **Developer mode** at `chrome://extensions` and click **Update**. [Unpacked copies have a different process](TESTING.md#update-or-remove).

## Test instructions

Open the extension popup. Under **Paste PGN**, paste this completed game and choose **Review PGN**. No account, login or API key is required.

```pgn
1. e4 e5 2. Nf3 Nc6 3. Bc4 Nd4 4. Nxe5 Qg5 5. Nxf7 Qxg2 6. Rf1 Qxe4+ 7. Be2 Nf3# 0-1
```

Wait for the summary, choose **Start Review**, select **5.Nxf7** and click **Best**. The board should show **Bxf7+**. Choose **Try it**, then **Resume** to return to the game.

For the second feature, open the popup and choose **Opening Trainer**. On any repertoire card choose **Learn** to be shown a line, or **Drill** to play it from memory. **Hint** marks the piece to move, and a second press shows the move. No account or network access is needed.

## Listing

**Free Chess Review**

Free chess study: review your finished games and practice your openings, with Stockfish running locally in your browser.

### Description

Study your own chess for free. See where a finished game turned, then practice the openings you play.

**Review a game.** Open Free Review from a Chess.com or Lichess game page, find your latest game from the toolbar or paste a completed PGN. No account or subscription is required.

- Save a Chess.com username once to review new games automatically in a background tab. This option is on by default. You can turn it off in the popup. Results depend on publication in the public archive.
- Step through the game on an interactive board and compare your moves with Stockfish’s recommendations.
- Try a different move on the review board, follow a suggested reply, and jump back to the recorded game.
- Ask Stockfish to search one position more deeply without rerunning the whole game.
- Select a turning point on the evaluation graph to see the position and the change in winning chances.
- Compare accuracy and move ratings for both players.
- Retry mistakes and blunders on a board that hides the answer.
- See accuracy by time class and find common blunder patterns across locally cached games.
- Choose Quick, Standard or Deep analysis and reopen past reviews from the local cache.

**Practice your openings.** The Opening Trainer is a separate study page, opened from the popup.

- Five repertoires for club players: the Vienna Game, the Fantasy Variation against the Caro-Kann and the Alapin against the Sicilian as White, and the King's Indian and the Caro-Kann as Black. Each of your moves has a short explanation and each line ends with a plan.
- Learn a line move by move, then drill it from memory. Moves you miss come back sooner.
- Your opponent plays the replies club players choose most often, taken from the open Lichess game database.
- Play on from the end of a line against Stockfish at a limited strength.
- Check your recent finished games to see where you or your opponent left your repertoire.
- Change moves, add replies, and import or export PGN.

Built-in move explanations work locally. Optional AI explanations require your own OpenAI API key and may incur charges. Stockfish runs on your device. The extension supports finished standard chess games only. It never reads a live board or adds evaluation arrows to a game site, and the Opening Trainer cannot be used on a game page.

Free software under GNU GPL version 3. Powered by Stockfish and chessground.

[Source code and build instructions](https://github.com/sameer-a05/free-chess-game-reviews) · [Privacy statement](https://github.com/sameer-a05/free-chess-game-reviews/blob/main/docs/PRIVACY.md)

Not affiliated with, endorsed by, or sponsored by Chess.com.

## Screenshots

Use the [128 × 128 icon](../public/icons/128.png) and one to five [screenshots](https://developer.chrome.com/docs/webstore/images). These PNGs are 1280 × 800.

1. [Compare both players in the summary](screenshots/summary.png)
2. [Review a blunder](screenshots/mid-game.png)
3. [Explore an alternative](screenshots/variation.png)
4. [Review the opening](screenshots/start.png)
5. [See the checkmate and final accuracy](screenshots/end.png)

## Dashboard disclosures

**Single purpose** — Free chess study: review your finished games and practice your openings, all in your browser.

| Access | Why the extension needs it |
| --- | --- |
| `storage` | Save the username, settings, optional key, completed reviews, opening practice history, repertoire edits and the recent games in the repertoire report locally. Use session storage to pass PGNs and remember pending and handled game IDs. |
| `alarms` | Check for newly archived games while playing on Chess.com and for up to ten minutes after the last page signal. The user can turn off these checks. |
| `https://api.chess.com/*` | Validate a username and read public monthly archives to locate finished games, including the recent games in the repertoire report. |
| `https://www.chess.com/*` content script | Detect the Play Online route, follow single-page navigation and display a floating button on supported game URLs. It checks only the URL and leaves the board alone. |
| `https://lichess.org/*` | Show the floating button on game links and use the public game export API to check completion and fetch finished games. The repertoire report can read the recent finished games of a Lichess username the user enters. |
| Optional `https://api.openai.com/*` | Only when the user saves a personal key, for on-demand explanations of individual moves. |

**Privacy** — [Use this public policy URL](https://github.com/sameer-a05/free-chess-game-reviews/blob/main/docs/PRIVACY.md). The developer operates no server or telemetry. Review all data categories in the current dashboard, including identifiers, authentication information and user content. Account for outgoing requests even when they go directly to another service.

- The Chess.com public API receives a username for manual and automatic lookups. Lichess receives a public game ID for export, or the Lichess username entered in the repertoire report when the user selects **Check recent games**.
- Chrome stores the usernames, preferences, review history, opening practice history and the moves of recent finished games for the repertoire report locally. An optional personal OpenAI API key is stored locally without encryption.
- With permission, an on-demand AI explanation sends that key for authentication and the selected position, move and engine line to OpenAI. The feature is optional. Never include a real key in the listing, screenshots or reviewer instructions.

**Remote code** — None. JavaScript, WebAssembly, styles and images are bundled. The extension allows local WebAssembly compilation for Stockfish.
