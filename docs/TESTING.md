# Try Free Chess Review 1.4.0

Use desktop Chrome. You can try a complete review without a Chess.com account, a subscription or an API key.

## Install

To let Dots handle installation, [copy this prompt into Dots](DOTS.md). To install manually, follow these steps.

1. Download [**free-chess-review-1.4.0-chrome.zip**](https://github.com/sameer-a05/free-chess-game-reviews/raw/refs/heads/test-builds/free-chess-review-1.4.0-chrome.zip) from the [test builds branch](https://github.com/sameer-a05/free-chess-game-reviews/tree/test-builds).
2. Extract the ZIP to a folder you can keep. Open that folder and look for `manifest.json` next to `popup.html`.
3. Enter `chrome://extensions` in Chrome’s address bar. Turn on **Developer mode**, click **Load unpacked**, and select the folder containing `manifest.json`.
4. Open Chrome’s extensions menu and pin **Free Chess Review**. Wait until any game in progress has ended before refreshing Chess.com tabs.

### Why does the folder look empty?

Chrome asks for a folder and can hide the individual files. In Finder or File Explorer, confirm that `manifest.json`, `popup.html`, `review.html` and the `stockfish` folder are together. In Chrome, select that folder from its parent or click **Select Folder** or **Open** while inside it. If the folder really is empty in Finder or File Explorer, extract the Chrome ZIP again into a fresh folder.

If the folder has `package.json` and `src` instead, you downloaded the source. Use the Chrome ZIP above or [build the extension](../README.md#build-and-verify).

## Try a review immediately

Select the extension icon, paste this completed game into **Paste PGN** and choose **Review PGN**. Leave **Standard · 18** selected.

```pgn
1. e4 e5 2. Nf3 Nc6 3. Bc4 Nd4 4. Nxe5 Qg5 5. Nxf7 Qxg2 6. Rf1 Qxe4+ 7. Be2 Nf3# 0-1
```

The game summary appears right away and fills in while Stockfish works. When **Start Review** turns green, click it. Select **5.Nxf7** in the move list and look for **Blunder**. Click **Best** to see **Bxf7+** on the board from the position before the mistake, then **Try it**. The trial line appears under move 4 in the list. Click **Reply** to see Black's best answer. **Resume** or **Escape** returns to the original mistake. Press **End** to see **Checkmate, 0-1**, and **Summary** to go back to the counts.

![Game summary](screenshots/summary.png)

![Review of the knight capture](screenshots/mid-game.png)

Click the portrait beside the move explanation. Choose **Mira**, **Jonah**, **Lin** or **Theo**. The portrait changes across open reviews and stays selected the next time you use this Chrome profile. The position and Stockfish recommendations stay the same.

![Four coach portraits in the picker](screenshots/coaches.png)

## Try the Opening Trainer

Select the extension icon and choose **Opening Trainer**. It works offline and needs no account. Five repertoires are ready:

| You play | Repertoire |
| --- | --- |
| White, against 1...e5 | Vienna Game |
| White, against the Caro-Kann | Fantasy Variation (3.f3) |
| White, against the Sicilian | Alapin (2.c3) |
| Black, against everything except 1.e4 | King’s Indian |
| Black, against 1.e4 | Caro-Kann |

1. On a repertoire card choose **Learn**. The trainer shows a line move by move with the reason for each move, then asks you to play it back.
2. Choose **Drill** to play a line from memory. **Hint** marks the piece to move, and a second press shows the move. Lines you miss come back sooner.
3. When a line ends, choose **Play it out** to continue against Stockfish at a limited strength.
4. After you review one of your own games that follows a repertoire, **Practice this line** on the review page opens the trainer at that point.

![Opening Trainer home](screenshots/trainer-home-1280.png)

## Try your own games without copying moves

Save your Chess.com username once. To check an existing game immediately, choose **Review my last game**. For new games, leave **Auto-review my games** enabled and play normally on Chess.com in the same Chrome profile. After Chess.com archives a finished standard game, the extension starts analysis in a background tab and leaves the play tab focused.

Archive publication can take time. Leave Chrome open while you wait. If the automatic check window expires, use **Review my last game** once the game appears in your archive. If you have no recent games, the sample above works offline.

## Update or remove

**Already installed from a ZIP?** [Let Dots update it](DOTS.md#update-an-existing-copy) or follow these steps. You can skip Git and the build tools.

1. Open `chrome://extensions` in the same profile, enable **Developer mode**, and open **Details** on Free Chess Review. Check the version and **Loaded from** path. Skip the update if you already have the latest version.
2. Close finished review tabs. Extract the [latest Chrome ZIP](https://github.com/sameer-a05/free-chess-game-reviews/tree/test-builds) to a temporary folder. Back up the existing extension folder and replace its contents at the **same path**. Keep `manifest.json` directly inside that folder.
3. On the existing card, click the circular **Reload** arrow. Check the version, open the popup, and refresh Chess.com or Lichess tabs when any live game has finished. If needed, put the backup files back at the same path and reload.

**Remove** clears local settings and saved reviews. **Load unpacked** is for the first installation. Chrome’s **Update** checks the Web Store. It cannot download new builds from GitHub.

**After a [store release](STORE.md)**, disable the unpacked copy before installing the store listing once. Expect a different extension ID. Save your username again and keep the old copy disabled if you want access to its history. Chrome automatically updates store installations as new versions are published.
