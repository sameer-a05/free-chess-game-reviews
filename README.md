# Free Chess Review · Desktop Chrome test builds

[**Download the Chrome extension ZIP · 1.4.0**](https://github.com/sameer-a05/free-chess-game-reviews/raw/refs/heads/test-builds/free-chess-review-1.4.0-chrome.zip) · [Installation and sample game](https://github.com/sameer-a05/free-chess-game-reviews/blob/main/docs/TESTING.md)

[Install with Dots](https://github.com/sameer-a05/free-chess-game-reviews/blob/main/docs/DOTS.md) · [What changed in 1.4.0](https://github.com/sameer-a05/free-chess-game-reviews/blob/main/STATUS.md)

SHA-256 of the 1.4.0 ZIP: `f9aa993ee4fc5b05cbb211a69c64dbef66e815c7c6cae4eb74eb7e0acfea45b3`

Version 1.4.0 adds move sounds and the Opening Trainer to the game review. The trainer has five repertoires. As White: the Vienna Game, the Fantasy against the Caro-Kann and the Alapin against the Sicilian. As Black: the King’s Indian against 1.d4, 1.c4, 1.Nf3 and most other first moves, and the Caro-Kann against 1.e4. Open it with the **Opening Trainer** button in the popup.

Already installed? [Update in place with Dots](https://github.com/sameer-a05/free-chess-game-reviews/blob/main/docs/DOTS.md#update-an-existing-copy). Keep the existing extension and reload it after replacing the files in the same folder.

For a first installation, extract the extension ZIP, open `chrome://extensions`, enable **Developer mode** and choose **Load unpacked**. Select the extracted folder containing `manifest.json`. Keep the folder in place while testing.

This branch holds the builds for local testing. Each extension ZIP has the Chrome Manifest V3 files at its root. GitHub’s **Code → Download ZIP** is the source and won’t load in Chrome. There is no Chrome Web Store release yet.

## All builds

| Version | Matching source and build instructions | Verification |
| --- | --- | --- |
| **1.4.0** (current) | [a83e268](https://github.com/sameer-a05/free-chess-game-reviews/tree/a83e2686731609c4d74bc9d75a37bb199bcc3d75) | [SHA-256 checksum](SHA256SUMS.txt) |
| 1.3.0 | [09a0a03](https://github.com/sameer-a05/free-chess-game-reviews/tree/09a0a03f448a27333cc32eafd3825df7cbcd68c0) | [SHA-256 checksum](SHA256SUMS.txt) |
| 1.2.1 | [8d8ac94](https://github.com/sameer-a05/free-chess-game-reviews/tree/8d8ac944984f667b5818c032e253c6cc38ca06b8) | [SHA-256 checksum](SHA256SUMS.txt) |
| 1.2.0 | [7cf6102](https://github.com/sameer-a05/free-chess-game-reviews/tree/7cf610259017db4fcc23b6b06eb31101de7a4148) | [SHA-256 checksum](SHA256SUMS.txt) |

Older ZIPs: [1.3.0](https://github.com/sameer-a05/free-chess-game-reviews/raw/refs/heads/test-builds/free-chess-review-1.3.0-chrome.zip) · [1.2.1](https://github.com/sameer-a05/free-chess-game-reviews/raw/refs/heads/test-builds/free-chess-review-1.2.1-chrome.zip) · [1.2.0](https://github.com/sameer-a05/free-chess-game-reviews/raw/refs/heads/test-builds/free-chess-review-1.2.0-chrome.zip)

### Alapin preview (replaced by 1.4.0)

The [trainer preview ZIP](https://github.com/sameer-a05/free-chess-game-reviews/raw/refs/heads/test-builds/free-chess-review-trainer-preview-alapin.zip) had only the Alapin repertoire. **Use 1.4.0 instead.** It has the Alapin and the four other repertoires. The preview stays here for reference. Its SHA-256 is `d96d7aef00cdfb7af00430475066e217ba73b915fdb81262a3b7cc3df6382484` and its source is [44f35b0](https://github.com/sameer-a05/free-chess-game-reviews/tree/44f35b02b416fcc6aa7134896286fb23f1bee843). Chrome shows it as version 1.3.0.

If you loaded the preview from its own folder, Chrome treats it as a separate extension with its own practice history. To keep that history, update the preview’s folder in place with the 1.4.0 files, and turn the other copy off. If you only want your own opening lines, choose **Edit repertoire → Export PGN** in the preview and **Import PGN** in 1.4.0. Then turn the preview off.

[Privacy](https://github.com/sameer-a05/free-chess-game-reviews/blob/main/docs/PRIVACY.md) · [GPL-3.0 license](https://github.com/sameer-a05/free-chess-game-reviews/blob/main/LICENSE) · [Third-party notices and corresponding sources](https://github.com/sameer-a05/free-chess-game-reviews/blob/main/THIRD_PARTY.md)

Not affiliated with, endorsed by, or sponsored by Chess.com.

## For the publisher

[Store assets for 1.4.0](https://github.com/sameer-a05/free-chess-game-reviews/raw/refs/heads/test-builds/free-chess-review-1.4.0-store-assets.zip) · [Publishing guide](https://github.com/sameer-a05/free-chess-game-reviews/blob/main/docs/STORE.md)

The store assets ZIP has the icon, five screenshots, the promo image, the description, the privacy text and the reviewer instructions. It does not contain the extension. In the Developer Dashboard, upload **free-chess-review-1.4.0-chrome.zip** as it is, without extracting it. Then fill in the listing from the store assets.

Nothing has been submitted to the Chrome Web Store. The [1.3.0 kit](https://github.com/sameer-a05/free-chess-game-reviews/raw/refs/heads/test-builds/free-chess-review-1.3.0-store-assets.zip) is kept for reference. Do not use it for 1.4.0.
