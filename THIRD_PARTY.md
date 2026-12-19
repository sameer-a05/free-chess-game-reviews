# Third-party notices

Free Chess Review is licensed under [GNU GPL version 3](LICENSE). The following notices apply to the components shipped with the extension. Source links are for reference and building. The extension loads its code and assets from its own package.

## Stockfish 19 Lite and Stockfish.js 19.0.2

[Stockfish](https://github.com/official-stockfish/Stockfish) by T. Romstad, M. Costalba, J. Kiiski, G. Linscott and other contributors. [Stockfish.js](https://github.com/nmrugg/stockfish.js/tree/v19.0.2) by Nathan Rugg, copyright © 2026 Chess.com, LLC. Both are distributed under GPL version 3. The [lite network nn-61e7af4bb97d](https://tests.stockfishchess.org/nns?network_name=nn-61e7af4bb97d) is credited to Chris Bao (sscg13).

The build copies the Lite single-threaded and threaded JavaScript workers and their matching WebAssembly files unchanged from the pinned npm package. The [versioned source and build instructions](https://github.com/nmrugg/stockfish.js/blob/v19.0.2/README.md) describe building Stockfish.js with Emscripten.

## chessground 9.2.1

[Board source and styles](https://github.com/lichess-org/chessground/tree/7179b0e472ffafa397a4a5db7aeffb8fdcdb7ac5) by Thibault Duplessis and the Lichess contributors, GPL version 3 or later. This distribution uses GPL version 3. The extension styles the board with its own CSS.

This release uses original vector pieces and four original AI-generated illustrated coach portraits in `src/ui/coaches.png`. The chessground piece theme is no longer bundled.

## chess.js 1.4.0

[Rules and PGN source](https://github.com/jhlywa/chess.js/tree/ce1ff9e9fc342984ff75ca475ab39f37888cb28a), BSD 2-Clause.

```text
Copyright (c) 2025, Jeff Hlywa (jhlywa@gmail.com)
All rights reserved.

Redistribution and use in source and binary forms, with or without
modification, are permitted provided that the following conditions are met:

1. Redistributions of source code must retain the above copyright notice,
   this list of conditions and the following disclaimer.
2. Redistributions in binary form must reproduce the above copyright notice,
   this list of conditions and the following disclaimer in the documentation
   and/or other materials provided with the distribution.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS"
AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE
IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE
ARE DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT OWNER OR CONTRIBUTORS BE
LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR
CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF
SUBSTITUTE GOODS OR SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS
INTERRUPTION) HOWEVER CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN
CONTRACT, STRICT LIABILITY, OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE)
ARISING IN ANY WAY OUT OF THE USE OF THIS SOFTWARE, EVEN IF ADVISED OF THE
POSSIBILITY OF SUCH DAMAGE.

```

## Build and browser helpers

[WXT 0.21.5 and @wxt-dev/browser 0.3.10](https://github.com/wxt-dev/wxt) and [Vite 8.4.2](https://github.com/vitejs/vite) provide the extension build and runtime helpers. Their MIT license notices follow.

```text
MIT License

Copyright (c) 2023 Aaron
Copyright (c) 2019-present, VoidZero Inc. and Vite contributors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

```

## Opening names

[lichess-org/chess-openings](https://github.com/lichess-org/chess-openings/tree/48a8c0e733facfdc9a3723fe882e51ec28014074) is dedicated to the public domain under [CC0](https://creativecommons.org/publicdomain/zero/1.0/). The five CC0 tables contain 3,865 named lines. This package includes all 3,865 named positions and 4,117 unnamed intermediate positions, keyed by the first four FEN fields using chess.js. Run `node scripts/openings.mjs PATH_TO_TSV_DIRECTORY` to regenerate it.

## Opening Trainer popularity data

The opponent-reply weights in `src/trainer/repertoires/*.popularity.json` and the `weight` of each opponent move in the compiled packs are counts derived from the [Lichess open database](https://database.lichess.org/) (November 2026 standard rated games, the first 1 GB of `lichess_db_standard_rated_2026-11.pgn.zst`; rated blitz and rapid games where both players are rated 1400 to 2000). The database is released under [CC0](https://creativecommons.org/publicdomain/zero/1.0/). Only aggregate move counts are bundled, never games or player names. `node scripts/trainer/sample.mjs` downloads the same bytes and rebuilds the counts; the download stays out of Git. That script decompresses with [fzstd 0.1.1](https://github.com/101arrowz/fzstd) (MIT) at build time only; fzstd is not part of the extension. The repertoire moves, ideas and plans are original to this project and covered by its GPL version 3 license.

## Sounds

The seven sounds in `public/sounds/` are original to this project. `scripts/sounds.mjs` synthesizes them from decaying sine resonances and seeded, filtered noise, so `node scripts/sounds.mjs` regenerates the same files. No recordings, samples or third-party sound sets are used, and nothing is copied from or modeled on another site's audio files. They are part of Free Chess Review and covered by its GPL version 3 license.

| File | Event | Source | License |
|---|---|---|---|
| `move.wav` | Move | Original, synthesized by `scripts/sounds.mjs` | GPL-3.0 (this project) |
| `capture.wav` | Capture, including en passant | Original, synthesized by `scripts/sounds.mjs` | GPL-3.0 (this project) |
| `castle.wav` | Castling | Original, synthesized by `scripts/sounds.mjs` | GPL-3.0 (this project) |
| `check.wav` | Check | Original, synthesized by `scripts/sounds.mjs` | GPL-3.0 (this project) |
| `promote.wav` | Promotion | Original, synthesized by `scripts/sounds.mjs` | GPL-3.0 (this project) |
| `end.wav` | Checkmate or game end | Original, synthesized by `scripts/sounds.mjs` | GPL-3.0 (this project) |
| `illegal.wav` | Illegal move attempt | Original, synthesized by `scripts/sounds.mjs` | GPL-3.0 (this project) |
