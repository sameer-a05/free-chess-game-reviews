# Install or update Free Chess Review with Dots

Dots can install the extension on your computer for you. Copy one of the two prompts below.

Version 1.4.0 reviews your finished games, plays move sounds and includes the Opening Trainer with five repertoires. [See what you can try](TESTING.md).

## Update an existing copy

Save this prompt for repeat updates. It uses the latest published test ZIP, so you can reuse it on the next version.

```text
Update my existing unpacked Free Chess Review in the desktop Chrome profile I use for Chess.com. At chrome://extensions, find its version and the exact “Loaded from” folder in Details. If it came from the Chrome Web Store, use Chrome’s Update button instead and stop. If the existing copy or folder is unclear, stop and tell me.

Check https://github.com/sameer-a05/free-chess-game-reviews/tree/test-builds for the latest free-chess-review-VERSION-chrome.zip. Compare numeric versions. Skip if already up to date. Verify the ZIP against SHA256SUMS.txt on that branch, then extract to a temporary folder. Check manifest.json at the root for Free Chess Review, the expected version, and Manifest V3. Stop on a mismatch.

Close finished review tabs when safe. Back up the existing dedicated unpacked extension folder outside that folder. Leave any unrelated files, source repositories, and browser data alone. Put the new extension files at the same path with manifest.json in the same place. Use the circular Reload button on the existing extension card in Developer mode. Never click Remove or Load unpacked. Verify one enabled copy, the new version, no errors, and that my saved settings are intact. Leave games in progress alone. Report the result and backup path without exposing private settings.
```

## Install version 1.4.0

Copy this entire block into Dots on the computer where you use desktop Chrome.

```text
Install and pin Free Chess Review 1.4.0 for me in the desktop Chrome profile I use for Chess.com. Perform the steps on my computer. Ask me only if a required click or permission is blocked, or if you can’t tell which profile to use.

1. Download the built extension from this exact URL.
https://github.com/sameer-a05/free-chess-game-reviews/raw/refs/heads/test-builds/free-chess-review-1.4.0-chrome.zip
If a checksum tool is available, verify the ZIP has this SHA-256 before extracting. Stop if it differs.
f9aa993ee4fc5b05cbb211a69c64dbef66e815c7c6cae4eb74eb7e0acfea45b3

2. Extract the ZIP to a fresh folder. In the normal file manager, find the folder with manifest.json, popup.html, review.html and the stockfish folder side by side. Verify the manifest says Free Chess Review, version 1.4.0. GitHub’s Code > Download ZIP gives you source files and won't work here.

3. Open chrome://extensions in that Chrome profile. Check for an existing copy. If already installed as an unpacked extension, use Details to find the current folder. If older, back up that dedicated extension folder, update its files at the same path and click Reload. Keep my existing settings and reviews. Do not uninstall, duplicate or downgrade it.

4. For a new install, keep the verified files in a permanent local folder named Free Chess Review in Documents. Enable Developer mode at chrome://extensions, click Load unpacked and select the folder containing manifest.json. Chrome's folder chooser may hide all individual files. Select the folder itself from its parent or click Select Folder or Open inside it. Never select the ZIP, an individual file or a subfolder like stockfish. Leave the folder in place.

5. Verify exactly one enabled Free Chess Review card shows 1.4.0 with no errors. Pin it through Chrome’s Extensions menu. Open its popup and confirm Review my last game, Opening Trainer, Paste PGN and Move sounds are visible. Click Opening Trainer and confirm five repertoires appear: Vienna Game, vs Caro-Kann: Fantasy, vs Sicilian: Alapin, King's Indian Defense and Caro-Kann Defense. Leave my games and account settings alone. Report the version, install path and result. If anything fails, give me the exact error.
```

[Try a sample review](TESTING.md#try-a-review-immediately) · [Try the move sounds](TESTING.md#try-the-move-sounds) · [Try the Opening Trainer](TESTING.md#try-the-opening-trainer) · [Check the published ZIP’s SHA-256](https://github.com/sameer-a05/free-chess-game-reviews/blob/test-builds/SHA256SUMS.txt)
