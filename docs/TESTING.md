# Try Free Chess Review 1.2.0

Use desktop Chrome. You can try a complete review without a Chess.com account, a subscription or an API key.

## Install

1. Download [**free-chess-review-1.2.0-chrome.zip**](https://github.com/sameer-a05/free-chess-game-reviews/raw/refs/heads/test-builds/free-chess-review-1.2.0-chrome.zip) from the [test builds branch](https://github.com/sameer-a05/free-chess-game-reviews/tree/test-builds).
2. Extract the ZIP to a folder you can keep. Open that folder and look for `manifest.json` next to `popup.html`.
3. Enter `chrome://extensions` in Chrome’s address bar. Turn on **Developer mode**, click **Load unpacked**, and select the folder containing `manifest.json`.
4. Open Chrome’s extensions menu and pin **Free Chess Review**. Refresh any Chess.com tabs that were open during installation.

If the folder has `package.json` and `src` instead, you downloaded the source. Use the Chrome ZIP above or [build the extension](../README.md#build-and-verify).

## Try a review immediately

Select the extension icon, paste this completed game into **Paste PGN** and choose **Review PGN**. Leave **Standard · 18** selected.

```pgn
1. e4 e5 2. Nf3 Nc6 3. Bc4 Nd4 4. Nxe5 Qg5 5. Nxf7 Qxg2 6. Rf1 Qxe4+ 7. Be2 Nf3# 0-1
```

Once analysis finishes, select **5.Nxf7**. Look for **Blunder** and the suggested **Bxf7+**. Choose **Play Bxf7+ instead** and follow the suggested reply. **Escape** returns to the original mistake. Press **End** to see **Checkmate, 0-1**.

![Review of the knight capture](screenshots/mid-game.png)

## Try your own games without copying moves

Save your Chess.com username once. To check an existing game immediately, choose **Review my last game**. For new games, leave **Auto-review my games** enabled and play normally on Chess.com in the same Chrome profile. After Chess.com archives a finished standard game, the extension starts analysis in a background tab and leaves the play tab focused.

Archive publication can take time. Leave Chrome open while you wait. If the automatic check window expires, use **Review my last game** once the game appears in your archive. If you have no recent games, the sample above works offline.

## Update or remove

For an update, replace the files in the same folder, click **Reload** on the extension at `chrome://extensions`, then refresh open Chess.com tabs. **Remove** uninstalls the extension and clears local settings and saved reviews.
