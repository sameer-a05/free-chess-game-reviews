# Third-party notices

Free Chess Review is licensed under [GNU GPL version 3](LICENSE). The following notices apply to the components shipped with the extension. Source links are for reference and building. The extension loads its code and assets from its own package.

## Stockfish 19 Lite and Stockfish.js 19.0.2

[Stockfish](https://github.com/official-stockfish/Stockfish) by T. Romstad, M. Costalba, J. Kiiski, G. Linscott and other contributors. [Stockfish.js](https://github.com/nmrugg/stockfish.js/tree/v19.0.2) by Nathan Rugg, copyright © 2026 Chess.com, LLC. Both are distributed under GPL version 3. The [lite network nn-61e7af4bb97d](https://tests.stockfishchess.org/nns?network_name=nn-61e7af4bb97d) is credited to Chris Bao (sscg13).

The build copies the Lite single-threaded and threaded JavaScript workers and their matching WebAssembly files unchanged from the pinned npm package. The [versioned source and build instructions](https://github.com/nmrugg/stockfish.js/blob/v19.0.2/README.md) describe building Stockfish.js with Emscripten.

## chessground 9.2.1

[Board source and styles](https://github.com/lichess-org/chessground/tree/7179b0e472ffafa397a4a5db7aeffb8fdcdb7ac5) by Thibault Duplessis and the Lichess contributors, GPL version 3 or later. This distribution uses GPL version 3. The extension styles the board with its own CSS.

The chess piece drawings by Colin M.L. Burnett (Cburnett) are included as embedded SVGs from the [chessground piece stylesheet](https://github.com/lichess-org/chessground/blob/7179b0e472ffafa397a4a5db7aeffb8fdcdb7ac5/assets/chessground.cburnett.css). The original [Wikimedia Commons chess set](https://commons.wikimedia.org/wiki/Category:SVG_chess_pieces) offers a GPL version 2 or later option. This distribution uses GPL version 3.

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

[lichess-org/chess-openings](https://github.com/lichess-org/chess-openings) is dedicated to the public domain under [CC0](https://creativecommons.org/publicdomain/zero/1.0/). This package includes a subset of short lines, converted to position keys with chess.js. Run `node scripts/openings.mjs PATH_TO_TSV_DIRECTORY` to regenerate it.
