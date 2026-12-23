# Publish Free Chess Review on the Chrome Web Store

This guide covers version 1.4.0, with game review, move sounds and the Opening Trainer. Nothing has been submitted to the store. You submit it yourself from your own developer account.

You need two downloads from the [test builds branch](https://github.com/sameer-a05/free-chess-game-reviews/tree/test-builds):

| File | What it is for |
| --- | --- |
| [free-chess-review-1.4.0-chrome.zip](https://github.com/sameer-a05/free-chess-game-reviews/raw/refs/heads/test-builds/free-chess-review-1.4.0-chrome.zip) | The extension. Upload this file to the store as it is. |
| [free-chess-review-1.4.0-store-assets.zip](https://github.com/sameer-a05/free-chess-game-reviews/raw/refs/heads/test-builds/free-chess-review-1.4.0-store-assets.zip) | The icon, five screenshots, promo image, description, privacy text and reviewer instructions. Extract it and copy from it. Do not upload it as the extension. |

The same images and description are in [docs/store/1.4.0](store/1.4.0/). The icon is in [public/icons](../public/icons/128.png).

For a friends-only trial, choose **Private** with trusted testers to restrict access by account, or **Unlisted** if anyone with the link may install it. Chrome handles updates for both. Choose **Public** for a searchable listing. Google [reviews all three options](https://developer.chrome.com/docs/webstore/cws-dashboard-distribution).

## First submission

1. Enable Google 2-Step Verification on an account you plan to keep. [Register as a developer](https://developer.chrome.com/docs/webstore/register), pay the one-time registration fee and complete the publisher, verification and contact fields.
2. Download `free-chess-review-1.4.0-chrome.zip` from the table above. Compare its SHA-256 with [SHA256SUMS.txt](https://github.com/sameer-a05/free-chess-game-reviews/blob/test-builds/SHA256SUMS.txt). Check that the root `manifest.json` identifies Free Chess Review 1.4.0 and Manifest V3. Keep the ZIP compressed. In the [Developer Dashboard](https://chrome.google.com/webstore/devconsole/), choose **Add new item** and upload that package. Do not upload the store assets ZIP, an older kit or GitHub’s source archive.
3. In **Store listing**, set the language, category and support contact. Use the [listing copy](#listing) and [images](#screenshots).
4. Complete **Privacy practices** using the [disclosures below](#dashboard-disclosures). Check them against the final build and confirm the public policy link shows the new trainer disclosures when signed out. Add the [test instructions](#test-instructions).
5. Confirm that the public [repository](https://github.com/sameer-a05/free-chess-game-reviews) includes the source matching this ZIP and the [third-party notices](../THIRD_PARTY.md). Set **Distribution** to free, select regions and visibility and choose **Submit for Review** when ready. For a controlled launch, deselect automatic publishing and publish manually within [Google’s stated window](https://developer.chrome.com/docs/webstore/publish).
6. After publication, try **Add to Chrome** in a fresh profile. To move an unlisted trial to a public launch, change **Distribution** on the same item to **Public**, submit the change and publish when approved.

**Moving from an unpacked copy.** Before switching, use **Edit repertoire → Export PGN** to save any opening lines you want to keep. Disable the unpacked copy. The store installation may have a different extension ID. Chrome keeps data separate by ID, so you may need to save your username and import your opening lines again. PGN exports omit drill progress and review history. Keep the previous copy disabled to retain its local data. Removing it erases that data.

## Future releases

1. Increase the extension version. Follow the [build and verification instructions](../README.md#build-and-verify), test the new ZIP and publish the corresponding source, checksum and notices. Refresh the images and disclosures when behavior changes.
2. Open the **same item** in the dashboard, choose **Package → Upload New Package** and [submit for review and publish](https://developer.chrome.com/docs/webstore/update). GitHub pushes alone do not update the store.
3. [Chrome checks for updates](https://developer.chrome.com/docs/extensions/develop/concepts/extensions-update-lifecycle) at startup and every few hours. Close active extension tabs to let the update finish. For a manual check, enable **Developer mode** at `chrome://extensions` and click **Update**. [Unpacked copies have a different process](TESTING.md#update-or-remove).

## Test instructions

No account, API key or live game is required.

1. Open the popup. Under **Paste PGN**, paste the completed sample game below and choose **Review PGN**.
2. Wait for the summary, choose **Start Review**, select **5.Nxf7** and click **Best**. Expect **Bxf7+**. Choose **Try it**, then **Resume** to return to the recorded game.
3. Open the same popup and choose **Opening Trainer**. A new tab lists five repertoires. Choose **Learn** on the **vs Sicilian: Alapin** card and step forward twice to see White’s idea for **2.c3**. Use **Repertoires** to return.
4. Choose **Drill** on the Caro-Kann Defense card. After White plays **1.e4**, press **Hint** to mark the piece and again to see **1...c6**. Play the move. The trainer replies and asks for your next move.
5. Each move plays a sound. The speaker button and slider at the top of the page mute it and set the volume. The popup has the same controls under **Move sounds**.

```pgn
1. e4 e5 2. Nf3 Nc6 3. Bc4 Nd4 4. Nxe5 Qg5 5. Nxf7 Qxg2 6. Rf1 Qxe4+ 7. Be2 Nf3# 0-1
```

## Listing

Chrome reads the name **Free Chess Review** and this short description from the manifest. You don’t need to type them.

> Free chess study: review your finished games and practice your openings, with Stockfish running locally in your browser.

Paste the [plain-text description](store/1.4.0/description.txt) into the dashboard’s detailed description field.

## Screenshots

Use the [128 × 128 icon](../public/icons/128.png) and the [440 × 280 small promo PNG](store/1.4.0/promo-440x280.png) in their respective fields. The [editable promo artwork](store/1.4.0/promo-source.svg) is provided for future updates. The five screenshots below are 1280 × 800 PNGs. See [Chrome Web Store image guidance](https://developer.chrome.com/docs/webstore/images).

| Order | Screenshot | What it shows |
| --- | --- | --- |
| 1 | [Game review](store/1.4.0/01-game-review.png) | A blunder on f7, the coach’s explanation and the evaluation graph. |
| 2 | [Popup](store/1.4.0/02-popup.png) | One toolbar menu for reviewing the last game, pasting PGN and opening the trainer. |
| 3 | [Trainer home](store/1.4.0/03-trainer-home.png) | All five repertoires and the recent-games report. |
| 4 | [Learn](store/1.4.0/04-learn.png) | The idea behind 5.exd5 in the Alapin, with the move shown on the board. |
| 5 | [Drill](store/1.4.0/05-drill.png) | Practicing the Caro-Kann as Black, with feedback and the next reply. |

These captures use the Chromium production build at [f12bcbc](https://github.com/sameer-a05/free-chess-game-reviews/tree/f12bcbc6ad594bbe5605ea4e911eb1507ab5fc54) and the [sample game](../tests/fixtures/blackburne.pgn). The popup capture displays the extension’s popup over its trainer page at an enlarged scale. The trainer home uses a zoomed-out viewport to fit all five cards. The home screenshot shows 466, 273, 275, 358 and 338 positions, which matches the 1.4.0 repertoires. The Learn and Drill screenshots show explanation texts. If a count or one of those texts changes, retake the picture.

## Dashboard disclosures

**Single purpose.** Help players study their own chess by reviewing finished games and practicing their openings in the browser.

| Access | Why the extension needs it |
| --- | --- |
| `storage` | Keep settings, usernames, the optional API key, game reviews, trainer progress, opening edits and report data on the device. Pass PGNs, track pending checks and prevent duplicate review tabs using temporary session storage. |
| `alarms` | Check for newly archived games on supported Chess.com routes and for up to ten minutes after the last page signal when auto-review is enabled and a username is saved. |
| `https://api.chess.com/*` | Validate usernames and read public monthly archives for manual reviews, automatic reviews and the trainer report. |
| `https://www.chess.com/*` content script | Detect supported game URLs and Play Online, monitor page navigation and show a review button on game links. The script checks the URL and leaves the board alone. |
| `https://lichess.org/*` content script and host access | Detect supported game links, show the review button, check a public game’s completion and fetch its PGN. On request, retrieve recent finished games of a saved Lichess username for the report. |
| Optional `https://api.openai.com/*` | Use the player’s API key for an individual move explanation when explicitly requested. |

**Privacy.** Check that the [public privacy policy](https://github.com/sameer-a05/free-chess-game-reviews/blob/main/docs/PRIVACY.md) matches the [policy in this release](PRIVACY.md) before using its public URL. The developer operates no server or telemetry. Check the dashboard categories against the following behavior, including identifiers, authentication information, website content and user activity.

- Chrome stores local settings, finished-game details, practice progress, edits, drill schedules and a limited recent-games report. The extension inspects Chess.com and Lichess URLs for supported game routes. It does not read live board positions.
- Public lookups send a username to Chess.com or a public game ID or username to Lichess. The services receive the requesting IP address. The trainer checks recent games only on request.
- The optional OpenAI API key is stored locally without encryption. **Analysis → Explain with OpenAI** sends that key for authentication along with the selected position, move, recommendation and engine line. The standard **Explain** button works locally. Keep real credentials out of screenshots and test instructions.

**Remote code.** All executable JavaScript and WebAssembly are bundled. Stockfish compiles locally using the extension’s WebAssembly permission. Network responses supply data, never executable code.
