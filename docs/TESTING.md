# Try Free Chess Review 1.4.0

Use desktop Chrome. You can try a complete review and the Opening Trainer without a Chess.com account, a subscription or an API key. Version 1.4.0 adds move sounds and the Opening Trainer.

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

The game summary appears right away and fills in while Stockfish works. When **Start Review** turns green, click it. Select **5.Nxf7** in the move list and look for **Blunder**. Click **Best** to see **Bxf7+** on the board from the position before the mistake, then **Try it**. The trial line appears under move 4 in the list. Click **Reply** to see Black’s best answer. **Resume** returns to the original mistake. Press **End** to see **Checkmate, 0-1**, and click **Summary** to go back to the counts.

![Game summary](screenshots/summary.png)

![Review of the knight capture](screenshots/mid-game.png)

Click the portrait beside the move explanation. Choose **Mira**, **Jonah**, **Lin** or **Theo**. The portrait changes across open reviews and stays selected the next time you use this Chrome profile. The position and Stockfish recommendations stay the same.

![Four coach portraits in the picker](screenshots/coaches.png)

## Try the move sounds

1. In the sample review, press **Home**, then press **→** a few times. You hear a sound for each move. Captures and checks sound different from quiet moves.
2. Press **End**. You hear the game-end sound. Stepping back with **←** is silent.
3. Click the speaker button at the top of the review to turn sounds off. Click it again to turn them on. The slider sets the volume.
4. Open the popup. **Move sounds** has the same button and slider. A change in one place applies everywhere, including the Opening Trainer.

There are seven sounds: move, capture, castling, check, promotion, game end and illegal move. For the last one, drag a piece of the side to move to a square it can’t reach.

If you hear nothing, check that the speaker button is not muted, the slider is not at zero, and Chrome’s tab and your computer are not muted.

## Try the Opening Trainer

Select the extension icon and choose **Opening Trainer**. Lessons and drills work offline and need no account. Only **Check recent games** goes online, when you select it. Five repertoires are ready:

| You play | Card in the trainer | Positions |
| --- | --- | ---: |
| White, after 1.e4 e5 | Vienna Game | 466 |
| White, after 1.e4 c6 | vs Caro-Kann: Fantasy | 273 |
| White, after 1.e4 c5 | vs Sicilian: Alapin | 275 |
| Black, against 1.d4, 1.c4, 1.Nf3 and most other first moves | King’s Indian Defense | 358 |
| Black, against 1.e4 | Caro-Kann Defense | 338 |

1. On a card, choose **Learn**. Press **→** to go through the line. The coach gives the idea behind your moves. Then choose **Play it back** and play the line from memory.
2. Choose **Repertoires** to go back, then **Drill**. The trainer plays the opponent’s moves and you find yours. **Hint** marks the piece to move, and a second press shows the move. **Skip** plays the move for you. Both count as a miss, and that position comes back soon.
3. When the line ends, choose **Play it out** to continue against Stockfish. Pick a **Strength**. Choose **Stop and review** to see your moves graded.
4. On a card, choose **Edit repertoire**. Play a different move on the board to make it yours. **Turn off** takes a line out of your drills. **Export PGN** and **Import PGN** copy lines out and in. **Reset** removes all your changes to that repertoire.
5. Under **Repertoire report**, choose **Check recent games**. This needs your Chess.com username from the popup, or a Lichess username saved under **Detailed report**. It shows where you or your opponents left your lines.
6. Review one of your own games that followed a repertoire. The summary shows **Practice this line**. It opens the drill at that point.

![The Opening Trainer with all five repertoires](store/1.4.0/03-trainer-home.png)

## Try your own games without copying moves

Save your Chess.com username once. To check an existing game immediately, choose **Review my last game**. For new games, leave **Auto-review my games** enabled and play normally on Chess.com in the same Chrome profile. After Chess.com archives a finished standard game, the extension starts analysis in a background tab and leaves the play tab focused.

Archive publication can take time. Leave Chrome open while you wait. If the automatic check window expires, use **Review my last game** once the game appears in your archive. If you have no recent games, the sample above works offline.

## Update or remove

**Already installed from a ZIP?** [Let Dots update it](DOTS.md#update-an-existing-copy) or follow these steps. You can skip Git and the build tools.

1. Open `chrome://extensions` in the same profile, enable **Developer mode**, and open **Details** on Free Chess Review. Check the version and **Loaded from** path. Skip the update if you already have the latest version.
2. Close finished review tabs. Extract the [latest Chrome ZIP](https://github.com/sameer-a05/free-chess-game-reviews/tree/test-builds) to a temporary folder. Back up the existing extension folder and replace its contents at the **same path**. Keep `manifest.json` directly inside that folder.
3. On the existing card, click the circular **Reload** arrow. Check the version, open the popup, and refresh Chess.com or Lichess tabs when any live game has finished. If needed, put the backup files back at the same path and reload.

Updating this way keeps your username, reviews and trainer progress. **Remove** clears them all. **Load unpacked** is for the first installation. Chrome’s **Update** checks the Web Store. It cannot download new builds from GitHub.

**After a [store release](STORE.md)**, disable the unpacked copy before installing the store listing once. Expect a different extension ID. Save your username again. To move opening lines you edited, use **Export PGN** in the old copy and **Import PGN** in the new one. Keep the old copy disabled if you want access to its history. Chrome automatically updates store installations as new versions are published.

## What is not in 1.4.0

Faster reviews, better accuracy and more work on variations are planned for version 1.5.0. See [the current limits](../README.md#limits-and-what-comes-next).
