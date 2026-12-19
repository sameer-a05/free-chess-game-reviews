# Free Chess Review · Desktop Chrome test builds

[**Download the Chrome extension ZIP · 1.3.0**](https://github.com/sameer-a05/free-chess-game-reviews/raw/refs/heads/test-builds/free-chess-review-1.3.0-chrome.zip) · [Installation and sample game](https://github.com/sameer-a05/free-chess-game-reviews/blob/main/docs/TESTING.md)

[Install with Dots](https://github.com/sameer-a05/free-chess-game-reviews/blob/main/docs/DOTS.md) · [What changed in 1.3.0](https://github.com/sameer-a05/free-chess-game-reviews/blob/main/STATUS.md)

Already installed? [Update in place with Dots](https://github.com/sameer-a05/free-chess-game-reviews/blob/main/docs/DOTS.md#update-an-existing-copy). Keep the existing extension and reload it after replacing the files in the same folder.

For a first installation, extract the extension ZIP, open `chrome://extensions`, enable **Developer mode** and choose **Load unpacked**. Select the extracted folder containing `manifest.json`. Keep the folder in place while testing.

This branch holds a development build for local testing. The ZIP has the Chrome Manifest V3 files at its root. It is separate from the GitHub source archive. There is no Chrome Web Store release yet.

## Opening Trainer preview (Alapin only, not a release)

[**Download the trainer preview ZIP · Alapin**](https://github.com/sameer-a05/free-chess-game-reviews/raw/refs/heads/test-builds/free-chess-review-trainer-preview-alapin.zip) · SHA-256 `d96d7aef00cdfb7af00430475066e217ba73b915fdb81262a3b7cc3df6382484` · source [44f35b0](https://github.com/sameer-a05/free-chess-game-reviews/tree/44f35b02b416fcc6aa7134896286fb23f1bee843) on `trainer/main`

A preview of the Opening Trainer with one repertoire, **White vs the Sicilian: Alapin (2.c3)**. Open it with the **Opening Trainer** button in the popup. Everything else is the 1.3.0 review extension. Chrome shows its version as 1.3.0; it is not a new release, and the Vienna, Fantasy, King's Indian and Caro-Kann packs are not in it yet. Install it the same way as the builds below (Load unpacked, folder with `manifest.json`). To keep your 1.3.0 copy, load the preview from a different folder and turn the other copy off while testing.

| Version | Matching source and build instructions | Verification |
| --- | --- | --- |
| 1.3.0 | [09a0a03](https://github.com/sameer-a05/free-chess-game-reviews/tree/09a0a03f448a27333cc32eafd3825df7cbcd68c0) | [SHA-256 checksum](SHA256SUMS.txt) |
| 1.2.1 | [8d8ac94](https://github.com/sameer-a05/free-chess-game-reviews/tree/8d8ac944984f667b5818c032e253c6cc38ca06b8) | [SHA-256 checksum](SHA256SUMS.txt) |
| 1.2.0 | [7cf6102](https://github.com/sameer-a05/free-chess-game-reviews/tree/7cf610259017db4fcc23b6b06eb31101de7a4148) | [SHA-256 checksum](SHA256SUMS.txt) |

[Privacy](https://github.com/sameer-a05/free-chess-game-reviews/blob/main/docs/PRIVACY.md) · [GPL-3.0 license](https://github.com/sameer-a05/free-chess-game-reviews/blob/main/LICENSE) · [Third-party notices and corresponding sources](https://github.com/sameer-a05/free-chess-game-reviews/blob/main/THIRD_PARTY.md)

Not affiliated with, endorsed by, or sponsored by Chess.com.

## For the publisher

[Chrome Web Store submission kit for 1.3.0](https://github.com/sameer-a05/free-chess-game-reviews/raw/9f518de644f431ea2fa35a3458c5ba524ac31911/free-chess-review-1.3.0-store-assets.zip) · [Publishing guide](https://github.com/sameer-a05/free-chess-game-reviews/blob/main/docs/STORE.md)

Extract the kit once. Upload the enclosed **UPLOAD-1.3.0.zip** intact in the Developer Dashboard. The kit also contains the icon, five screenshots, description, privacy notes and reviewer instructions. The store package has the same executable files and permissions as the original test ZIP and includes the corrected opening dataset notice from the repository. The original test ZIP and its checksum are unchanged.
