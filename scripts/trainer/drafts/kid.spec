[Event "Opening Trainer: King's Indian Defense"]
[PackId "kid"]
[PackName "King's Indian Defense"]
[PackColor "b"]
[Exclude "e2e4"]
; Black repertoire with the King's Indian setup against everything except 1.e4: ...Nf6, ...g6,
; ...Bg7, ...d6 and ...O-O, then a central break: ...e5 against the Classical and the Fianchetto,
; ...c5 against 5.f3 and 5.f4. ...d6 always comes before any ...d5 idea, so the pack never drifts
; into a Grunfeld. Comments after Black moves are the idea of the move; {Plan: ...} comments
; describe the position at the end of a line. Transpositions merge.
min 400
maxply 18
main: d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5 O-O Nc6 d5 Ne7 Ne1 Nd7 Nd3 f5 Bd2 Nf6 f3 f4
main: d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 f3 O-O Be3 c5 +13
main: d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 f4 O-O Nf3 c5 d5 e6 Be2 exd5 cxd5 Re8 +6
main: d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Be2 O-O Bg5 c5 d5 h6 Be3 e6 +6
main: d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 h3 O-O Nf3 e5 d5 Nh5 +8
main: d4 Nf6 c4 g6 Nf3 Bg7 g3 O-O Bg2 d6 O-O Nbd7 Nc3 e5 e4 c6 h3 +5
main: d4 Nf6 Bf4 g6 e3 Bg7 Nf3 O-O Be2 d6 h3 +9
main: d4 Nf6 Bg5 g6 Bxf6 exf6 +12
main: d4 Nf6 Nf3 g6 Bg5 Bg7 Nbd2 O-O e3 d6 +8
main: d4 Nf6 Nf3 g6 e3 Bg7 Bd3 O-O O-O d6 +8
main: c4 Nf6 Nc3 g6 g3 Bg7 Bg2 O-O Nf3 d6 O-O e5 d3 Nc6 Rb1 a5 a3 +5
main: Nf3 Nf6 g3 g6 Bg2 Bg7 O-O O-O d3 d6 +10
line: d4 Nf6 c4 g6 Nc3 Bg7 Nf3 O-O
line: d4 Nf6 Nc3 g6 e4 d6
line: d4 Nf6 Nf3 g6 Bf4 Bg7 e3 O-O
trap: d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5 dxe5 dxe5 Qxd8 Rxd8 | Nxe5 Nxe4 +4
trap: d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Be3 O-O | Bd3 Ng4 +3
line: e3 Nf6 d4 g6
line: g3 Nf6 Bg2 g6
line: f4 Nf6 Nf3 g6
