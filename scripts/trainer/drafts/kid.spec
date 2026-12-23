[Event "Opening Trainer: King's Indian Defense"]
[PackId "kid"]
[PackName "King's Indian Defense"]
[PackColor "b"]
[Exclude "e2e4"]
; Black repertoire with the King's Indian setup against everything except 1.e4: ...Nf6, ...g6,
; ...Bg7, ...d6 and ...O-O, then a central break: ...e5 against the Classical, the h3 systems and
; the Fianchetto, ...c5 against 5.f3, 5.f4 and the Averbakh. With a White pawn on c4 the d-pawn goes
; to d6, never to d5, so the pack does not drift into a Grunfeld. Only when White plays Nc3 without
; c4 does Black answer ...d5, which stops e4. Comments after Black moves are the idea of the move;
; {Plan: ...} comments describe the position at the end of a line. Transpositions merge.
min 400
maxply 18
# Classical
main: d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5 O-O Nc6 d5 Ne7 Ne1 Nd7 Nd3 f5 Bd2 Nf6 f3 f4 c5 g5 cxd6 cxd6
line: d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5 O-O Nc6 d5 Ne7 Ne1 Nd7 Nd3 f5 f3 f4 Bd2 Nf6
line: d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5 O-O Nc6 d5 Ne7 Ne1 Nd7 Nd3 f5 exf5 Nxf5
line: d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5 O-O Nc6 d5 Ne7 Ne1 Nd7 Be3 f5
line: d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5 O-O Nc6 d5 Ne7 b4 Nh5 Re1 f5
line: d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5 O-O Nc6 d5 Ne7 Nd2 a5
line: d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5 O-O Nc6 Be3 Ng4 Bg5 f6
line: d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5 O-O Nc6 dxe5 dxe5
line: d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5 d5 a5 Bg5 h6 Bh4 Na6
line: d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5 d5 a5 O-O Na6
line: d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5 Be3 Ng4 Bg5 f6
line: d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5 dxe5 dxe5 Qxd8 Rxd8 Bg5 Re8 Nd5 Nxd5 cxd5 c6
trap: d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5 dxe5 dxe5 Qxd8 Rxd8 | Nxe5 Nxe4 Nxe4 Bxe5
line: d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Bd3 e5 d5 a5
line: d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Bg5 h6 Bh4 g5 Bg3 Nh5
line: d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Bg5 h6 Be3 Ng4
# h3 systems
main: d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 h3 O-O Nf3 e5 d5 Nh5 g3 f5 exf5 gxf5 Ng5 Qe8 Be2 Nf6
line: d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 h3 O-O Nf3 e5 d5 Nh5 Be2 Nf4
line: d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 h3 O-O Be3 e5 d5 a5
line: d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 h3 O-O Bg5 c5
# Samisch
main: d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 f3 O-O Be3 c5 Nge2 Nc6 d5 Ne5 Ng3 e6 Be2 exd5 cxd5 a6 a4 Bd7 O-O Rb8
line: d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 f3 O-O Be3 c5 dxc5 dxc5 Qxd8 Rxd8 Bxc5 Nc6
line: d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 f3 O-O Be3 c5 d5 e6
trap: d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 f3 O-O Be3 c5 | Bd3 Ng4 fxg4 cxd4 Bd2 dxc3
line: d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 f3 O-O Bg5 c5
line: d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 f3 O-O Bd3 c5
line: d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 f3 O-O Nge2 c5
# Four Pawns
main: d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 f4 O-O Nf3 c5 d5 e6 Be2 exd5 cxd5 Re8 e5 dxe5 fxe5 Ng4 Bg5 Qb6 O-O Nxe5
line: d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 f4 O-O Nf3 c5 d5 e6 Be2 exd5 cxd5 Re8 e5 dxe5 fxe5 Ng4 e6 fxe6 O-O exd5 Nxd5 Nc6
line: d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 f4 O-O Nf3 c5 d5 e6 Be2 exd5 exd5 Re8
line: d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 f4 O-O Nf3 c5 d5 e6 dxe6 fxe6
line: d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 f4 O-O Nf3 c5 dxc5 Qa5 Bd3 Qxc5
line: d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 f4 O-O Nf3 c5 Be2 cxd4 Nxd4 Nc6
line: d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 f4 O-O Nf3 c5 e5 dxe5 fxe5 Nfd7
line: d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 f4 O-O e5 dxe5 fxe5 Nfd7
# Averbakh and other fifth moves
main: d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Be2 O-O Bg5 c5 d5 h6 Be3 e6 Qd2 exd5 exd5 Kh7 h3 Re8
line: d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Be2 O-O Bg5 c5 dxc5 dxc5
line: d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Be2 O-O Be3 e5 d5 a5
line: d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Be2 O-O h3 e5
line: d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Bg5 O-O
line: d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Be3 O-O Qd2 c5
trap: d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Be3 O-O | Bd3 Ng4 Nge2 Nxe3 fxe3 c5
line: d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Bd3 O-O Nge2 e5 d5 a5
line: d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Bd3 O-O Nf3 e5
line: d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Bd3 O-O f4 c5
# 2.c4 without an early e4
line: d4 Nf6 c4 g6 Nc3 Bg7 Nf3 O-O e4 d6
line: d4 Nf6 c4 g6 Nc3 Bg7 Nf3 O-O Bg5 d6
line: d4 Nf6 c4 g6 Nc3 Bg7 Nf3 O-O Bf4 d6
line: d4 Nf6 c4 g6 Nc3 Bg7 Nf3 O-O e3 d6
line: d4 Nf6 c4 g6 Nc3 Bg7 Nf3 O-O g3 d6 Bg2 Nbd7 O-O e5
line: d4 Nf6 c4 g6 Nc3 Bg7 e3 O-O
line: d4 Nf6 c4 g6 Nc3 Bg7 Bg5 d6
line: d4 Nf6 c4 g6 Nc3 Bg7 Bf4 d6
line: d4 Nf6 c4 g6 Nf3 Bg7 Bg5 Ne4
line: d4 Nf6 c4 g6 e3 Bg7
main: d4 Nf6 c4 g6 Nf3 Bg7 g3 O-O Bg2 d6 O-O Nbd7 Nc3 e5 e4 c6 h3 exd4 Nxd4 Re8 Re1 Nc5 Qc2 a5
line: d4 Nf6 c4 g6 Nf3 Bg7 g3 O-O Bg2 d6 O-O Nbd7 Qc2 e5
line: d4 Nf6 c4 g6 Nf3 Bg7 g3 O-O Bg2 d6 Nc3 Nbd7
# London
main: d4 Nf6 Bf4 g6 e3 Bg7 Nf3 O-O Be2 d6 h3 Nbd7 O-O Qe8 c3 e5 Bh2 Qe7 Nbd2 e4
line: d4 Nf6 Bf4 g6 e3 Bg7 Nf3 O-O Be2 d6 O-O Nh5 Bg5 h6 Bh4 g5 Nfd2 Nf4 exf4 gxh4
line: d4 Nf6 Bf4 g6 e3 Bg7 Nf3 O-O Be2 d6 Nbd2 Nh5
line: d4 Nf6 Bf4 g6 e3 Bg7 Nf3 O-O Be2 d6 c3 Nh5
line: d4 Nf6 Bf4 g6 e3 Bg7 Nf3 O-O Bd3 d6 O-O Nh5
line: d4 Nf6 Bf4 g6 e3 Bg7 Nf3 O-O Bd3 d6 h3 Nbd7
line: d4 Nf6 Bf4 g6 e3 Bg7 Nf3 O-O c4 d6
line: d4 Nf6 Bf4 g6 e3 Bg7 Nf3 O-O Bc4 d6
line: d4 Nf6 Nf3 g6 Bf4 Bg7 e3 O-O
line: d4 Nf6 Nf3 g6 Bf4 Bg7 Nbd2 O-O
# Trompowsky
main: d4 Nf6 Bg5 g6 Bxf6 exf6 e3 Bg7 Bd3 O-O Nf3 f5 O-O d6 c4 Nd7 Nc3 Nf6
line: d4 Nf6 Bg5 g6 Bxf6 exf6 e3 Bg7 c4 O-O
line: d4 Nf6 Bg5 g6 Bxf6 exf6 c4 Bg7
line: d4 Nf6 Bg5 g6 Bxf6 exf6 h4 h5
line: d4 Nf6 Bg5 g6 c4 Bg7
line: d4 Nf6 Bg5 g6 Nc3 d5 Bxf6 exf6 e3 Bg7
# Torre, Colle and other 2.Nf3 setups
main: d4 Nf6 Nf3 g6 Bg5 Bg7 Nbd2 O-O e3 d6 Bd3 Nbd7 O-O h6 Bh4 e5 c3 Qe7
line: d4 Nf6 Nf3 g6 Bg5 Bg7 Nbd2 O-O e4 d6
line: d4 Nf6 Nf3 g6 Bg5 Bg7 Nbd2 O-O c3 d6
line: d4 Nf6 Nf3 g6 Bg5 Bg7 Nc3 d5
main: d4 Nf6 Nf3 g6 e3 Bg7 Bd3 O-O O-O d6 Nbd2 Nc6 e4 e5 c3 exd4 cxd4 a5
line: d4 Nf6 Nf3 g6 e3 Bg7 Bd3 O-O O-O d6 Nbd2 Nc6 e4 e5 dxe5 dxe5
line: d4 Nf6 Nf3 g6 e3 Bg7 Bd3 O-O O-O d6 Nbd2 Nc6 e4 e5 d5 Ne7
line: d4 Nf6 Nf3 g6 e3 Bg7 Bd3 O-O O-O d6 Nbd2 Nc6 c3 e5
line: d4 Nf6 Nf3 g6 e3 Bg7 Bd3 O-O O-O d6 c4 Nbd7
line: d4 Nf6 Nf3 g6 e3 Bg7 Bd3 O-O c3 d6
line: d4 Nf6 Nf3 g6 e3 Bg7 Bd3 O-O c4 d6
line: d4 Nf6 Nf3 g6 e3 Bg7 Nc3 d5
line: d4 Nf6 Nf3 g6 g3 Bg7 Bg2 O-O
# Nc3 without c4: ...d5
line: d4 Nf6 Nc3 d5 Bf4 g6 e3 Bg7
line: d4 Nf6 Nc3 d5 Bf4 g6 Nb5 Na6
line: d4 Nf6 Nc3 d5 Bf4 g6 Qd2 Bg7
line: d4 Nf6 Nc3 d5 Bg5 g6 e3 Bg7
line: d4 Nf6 Nc3 d5 e4 Nxe4 Nxe4 dxe4
line: d4 Nf6 Nc3 d5 Nf3 g6
line: d4 Nf6 Bf4 g6 Nc3 d5
line: d4 Nf6 Nf3 g6 Nc3 d5
# 1.c4 and 1.Nf3
main: c4 Nf6 Nc3 g6 g3 Bg7 Bg2 O-O Nf3 d6 O-O e5 d3 Nc6 Rb1 a5 a3 h6 b4 axb4 axb4 Be6
line: c4 Nf6 Nc3 g6 g3 Bg7 Bg2 O-O Nf3 d6 d3 e5
line: c4 Nf6 Nc3 g6 g3 Bg7 Bg2 O-O e3 d6
line: c4 Nf6 Nc3 g6 g3 Bg7 Bg2 O-O e4 d6
line: c4 Nf6 Nc3 g6 e4 d6 d4 Bg7
line: c4 Nf6 Nc3 g6 e4 d6 e5 dxe5
line: c4 Nf6 Nc3 g6 e4 d6 d3 Bg7
line: c4 Nf6 Nc3 g6 e4 d6 g3 Bg7
line: c4 Nf6 Nc3 g6 e4 d6 f4 Bg7
line: c4 Nf6 Nc3 g6 e4 d6 Nf3 Bg7
line: c4 Nf6 e3 g6
main: Nf3 Nf6 g3 g6 Bg2 Bg7 O-O O-O d3 d6 e4 e5 Nbd2 Nc6 c3 a5 Re1 Re8
line: Nf3 Nf6 g3 g6 Bg2 Bg7 O-O O-O d3 d6 Nbd2 e5
line: Nf3 Nf6 g3 g6 Bg2 Bg7 O-O O-O d3 d6 c4 e5 Nc3 Nc6
line: Nf3 Nf6 g3 g6 Bg2 Bg7 O-O O-O d4 d6
line: Nf3 Nf6 g3 g6 Bg2 Bg7 O-O O-O c4 d6
line: Nf3 Nf6 g3 g6 Bg2 Bg7 O-O O-O c3 d6
line: Nf3 Nf6 Nc3 d5
line: Nf3 Nf6 d3 g6
line: Nf3 Nf6 b3 g6
# Rare first moves: the same setup
line: e3 Nf6 d4 g6
line: e3 Nf6 b3 g6
line: e3 Nf6 c4 g6
line: e3 Nf6 d3 g6
line: e3 Nf6 Nf3 g6
line: e3 Nf6 g3 g6
line: e3 Nf6 c3 g6
line: e3 Nf6 Ne2 g6
line: e3 Nf6 Be2 g6
line: g3 Nf6 Bg2 g6
line: b3 Nf6 Bb2 g6 e3 Bg7
line: b3 Nf6 Bb2 g6 Bxf6 exf6
line: b3 Nf6 Bb2 g6 g3 Bg7
line: b3 Nf6 Bb2 g6 Nf3 Bg7
line: b3 Nf6 Bb2 g6 g4 Bg7
line: b3 Nf6 Bb2 g6 Nc3 Bg7
line: b3 Nf6 Bb2 g6 d3 Bg7
line: b3 Nf6 Bb2 g6 e4 d6
line: f4 Nf6 Nf3 g6
line: f4 Nf6 d4 g6
line: f4 Nf6 e3 g6
line: f4 Nf6 d3 g6

line: c4 Nf6 g3 g6 Bg2 Bg7
line: c4 Nf6 Nc3 g6 g3 Bg7 Bg2 O-O Nf3 d6 Kf1 e5
line: c4 Nf6 Nc3 g6 g3 Bg7 Bg2 O-O Nf3 d6 h4 e5
line: Nf3 Nf6 g3 g6 Bg2 Bg7 O-O O-O d3 d6 h3 e5
line: Nf3 Nf6 g3 g6 Bg2 Bg7 O-O O-O d3 d6 Bg5 e5
line: d4 Nf6 c4 g6 Nc3 Bg7 Nf3 O-O g3 d6 e4 e5
line: d4 Nf6 Bf4 g6 e3 Bg7 Nf3 O-O Bd3 d6 c4 Nh5
line: d4 Nf6 Bf4 g6 e3 Bg7 Nf3 O-O Bd3 d6 c3 Nh5
line: d4 Nf6 Bf4 g6 e3 Bg7 Nf3 O-O Bd3 d6 Nbd2 Nh5
trap: d4 Nf6 Bf4 g6 e3 Bg7 Nf3 O-O Bd3 d6 h3 Nbd7 O-O Qe8 | c3 e5 Bh2 e4
line: c4 Nf6 Nf3 g6
line: c4 Nf6 Nc3 g6 Nf3 Bg7
line: d4 Nf6 Bf4 g6 e3 Bg7 Nc3 d5
line: d4 Nf6 e3 g6 Nc3 d5
line: d4 Nf6 c4 g6 e3 Bg7 Nc3 O-O
line: d4 Nf6 Nf3 g6 e3 Bg7 Bd3 O-O O-O d6 b3 Nc6
