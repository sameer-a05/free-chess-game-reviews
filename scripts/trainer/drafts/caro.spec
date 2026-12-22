[Event "Opening Trainer: Caro-Kann"]
[PackId "caro"]
[PackName "Caro-Kann Defense"]
[PackColor "b"]
[Scope "e2e4"]
; Black repertoire against 1.e4 with 1...c6 and 2...d5: Advance 3...Bf5 with ...e6 and ...c5;
; Exchange 3...cxd5 with ...Nc6, ...Nf6 and ...Bg4; Panov 4...Nf6 with ...e6 and ...Be7; Classical
; 3.Nc3 or 3.Nd2 dxe4 4.Nxe4 Bf5; Fantasy 3.f3 e6; Two Knights 3...Bg4. Comments after Black moves
; are the idea of the move; {Plan: ...} comments describe the position at the end of a line.
; Transpositions merge.
min 400
maxply 18
# Advance
main: e4 c6 d4 d5 e5 Bf5 Nf3 e6 Be2 c5 O-O Nc6 c3 cxd4 cxd4 Nge7 Nc3 Bg4 Be3 Nf5 h3 Bxf3 Bxf3 Be7
main: e4 c6 d4 d5 e5 Bf5 Bd3 Bxd3 Qxd3 e6 Nf3 c5 c3 cxd4 cxd4 Nc6 O-O Nge7 Nc3 Nf5 a3 Be7 b4 O-O
line: e4 c6 d4 d5 e5 Bf5 Nc3 e6 g4 Bg6 Nge2 c5 h4 h5 Nf4 Bh7 Nxh5 Nc6 +2
line: e4 c6 d4 d5 e5 Bf5 Nf3 e6 Be2 c5 Be3 Qb6
line: e4 c6 d4 d5 e5 Bf5 Nf3 e6 Be2 c5 c3 Nc6
line: e4 c6 d4 d5 e5 Bf5 Bd3 Bxd3 Qxd3 e6 a3 c5
line: e4 c6 d4 d5 e5 Bf5 Bd3 Bxd3 Qxd3 e6 f4 c5
line: e4 c6 d4 d5 e5 Bf5 Bd3 Bxd3 Qxd3 e6 Nf3 c5 dxc5 Bxc5
main: e4 c6 d4 d5 e5 Bf5 h4 h5 Bd3 Bxd3 Qxd3 e6 Bg5 Qb6 +6
line: e4 c6 d4 d5 e5 Bf5 h4 h5 Bd3 Bxd3 Qxd3 e6 Nf3 c5 +2
line: e4 c6 d4 d5 e5 Bf5 h4 h5 Be2 e6 Bxh5 c5
line: e4 c6 d4 d5 e5 Bf5 h3 e6
line: e4 c6 d4 d5 e5 Bf5 Ne2 e6 Ng3 Bg6
line: e4 c6 d4 d5 e5 Bf5 c3 e6 Be3 Qb6
line: e4 c6 d4 d5 e5 Bf5 f4 e6 Bd3 Bxd3 Qxd3
line: e4 c6 d4 d5 e5 Bf5 f4 e6 Bd3 Bxd3 cxd3 Ne7
line: e4 c6 d4 d5 e5 Bf5 f4 e6 c4 Ne7
trap: e4 c6 d4 d5 e5 Bf5 f4 e6 | g4 Qh4+ Kd2 Be4 Nf3 Qf2+ Qe2 Qxf3
trap: e4 c6 d4 d5 e5 Bf5 f4 e6 | g4 Qh4+ Ke2 Bxg4+ Nf3 Bxf3+ Kxf3 Qh5+
line: e4 c6 d4 d5 e5 Bf5 c3 e6 Bd3 Bxd3 Qxd3
line: e4 c6 d4 d5 e5 Bf5 c3 e6 h3 c5
line: e4 c6 d4 d5 e5 Bf5 c4 e6 Nc3
line: e4 c6 d4 d5 e5 Bf5 g4 Be4 f3 Bg6
# Exchange
main: e4 c6 d4 d5 exd5 cxd5 Bd3 Nc6 c3 Nf6 Bf4 Bg4 Qb3 Qd7 Nd2 e6 Ngf3 Bd6 Bxd6 Qxd6 O-O O-O
line: e4 c6 d4 d5 exd5 cxd5 Bd3 Nc6 c3 Nf6 Bf4 Bg4 Qb3 Qd7 Nd2 e6 Ngf3 Bd6 Bxd6 Qxd6 Qxb7 Rb8
line: e4 c6 d4 d5 exd5 cxd5 Bd3 Nc6 c3 Nf6 Bf4 Bg4 Qb3 Qd7 Ne2 e6
line: e4 c6 d4 d5 exd5 cxd5 Bd3 Nc6 c3 Nf6 h3 e5 dxe5 Nxe5
line: e4 c6 d4 d5 exd5 cxd5 Bd3 Nc6 c3 Nf6 Ne2 e5
trap: e4 c6 d4 d5 exd5 cxd5 Bd3 Nc6 Nf3 Bg4 | h3 Bxf3 Qxf3 Nxd4
line: e4 c6 d4 d5 exd5 cxd5 Bd3 Nc6 Nf3 Bg4 O-O e6
line: e4 c6 d4 d5 exd5 cxd5 Nc3 Nc6 Bb5 Bf5
line: e4 c6 d4 d5 exd5 cxd5 Nf3 Nc6 Bb5 Bg4 h3 Bxf3 Qxf3 e6
line: e4 c6 d4 d5 exd5 cxd5 Nf3 Nc6 Bb5 Bg4 Qd3 Bxf3 Qxf3
line: e4 c6 d4 d5 exd5 cxd5 Bb5+ Nc6
line: e4 c6 d4 d5 exd5 cxd5 Nf3 Nc6 Be2 Bg4 h3 Bxf3 Bxf3 e6
line: e4 c6 d4 d5 exd5 cxd5 Nf3 Nc6 Nc3 Bg4 h3 Bxf3 Qxf3 e6
line: e4 c6 d4 d5 exd5 cxd5 Nf3 Nc6 c3 Bg4 h3 Bxf3 Qxf3 e6
line: e4 c6 d4 d5 exd5 cxd5 Nf3 Nc6 Be2 Bg4 O-O e6
# Panov
main: e4 c6 d4 d5 exd5 cxd5 c4 Nf6 Nc3 e6 Nf3 Be7 cxd5 Nxd5 Bd3 Nc6 O-O O-O Re1 Bf6 Be4 Nce7 Ne5 Bd7
line: e4 c6 d4 d5 exd5 cxd5 c4 Nf6 Nc3 e6 Nf3 Be7 Bd3 dxc4 Bxc4 O-O
line: e4 c6 d4 d5 exd5 cxd5 c4 Nf6 Nc3 e6 Nf3 Be7 Be2 dxc4 Bxc4
line: e4 c6 d4 d5 exd5 cxd5 c4 Nf6 Nc3 e6 Nf3 Be7 Qb3 O-O
line: e4 c6 d4 d5 exd5 cxd5 c4 Nf6 Nc3 e6 cxd5 Nxd5
line: e4 c6 d4 d5 exd5 cxd5 c4 Nf6 Nf3 e6
# Classical
main: e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5 Ng3 Bg6 h4 h6 Nf3 Nd7 h5 Bh7 Bd3 Bxd3 Qxd3 e6 Bd2 Ngf6 O-O-O Be7
line: e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5 Ng3 Bg6 h4 h6 Nf3 Nd7 Bd3 Bxd3 Qxd3 e6
line: e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5 Ng3 Bg6 c3 e6
line: e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5 f3 e6
line: e4 c6 d4 d5 Nc3 dxe4 f3 exf3 Nxf3 Bf5
line: e4 c6 d4 d5 Nd2 dxe4 Nxe4
# Fantasy
main: e4 c6 d4 d5 f3 e6 Nc3 Bb4 Bf4 Ne7 Qd3 b6 Nge2 Ba6 Qe3 O-O
line: e4 c6 d4 d5 f3 e6 Nc3 Bb4 e5 c5
line: e4 c6 d4 d5 f3 e6 Nc3 Bb4 Qd3 Ne7
line: e4 c6 d4 d5 f3 e6 Nc3 Bb4 a3 Bxc3+ bxc3 Ne7
line: e4 c6 d4 d5 f3 e6 Bd3 c5
trap: e4 c6 d4 d5 f3 e6 Be3 dxe4 | fxe4 Qh4+ g3 Qxe4
# Second-move sidelines
main: e4 c6 Nc3 d5 Nf3 Bg4 h3 Bxf3 Qxf3 e6 exd5 cxd5 d4 Nc6 Be3 Nf6 Bd3 Bd6 O-O O-O
line: e4 c6 Nc3 d5 Nf3 Bg4 h3 Bxf3 Qxf3 e6 d3 Nf6
line: e4 c6 Nc3 d5 Nf3 Bg4 h3 Bxf3 Qxf3 e6 e5 Nd7
line: e4 c6 Nc3 d5 Nf3 Bg4 Be2 e6
line: e4 c6 Nc3 d5 Nf3 Bg4 d4 e6
line: e4 c6 Nc3 d5 Nf3 Bg4 exd5 cxd5 h3 Bxf3 Qxf3 e6
line: e4 c6 Nc3 d5 Nf3 Bg4 exd5 cxd5 d4 Nc6
line: e4 c6 Nc3 d5 exd5 cxd5 Bb5+ Bd7
line: e4 c6 Nf3 d5 e5 Bf5
line: e4 c6 Nf3 d5 exd5 cxd5 Bb5+ Bd7 Bxd7+ Nxd7
line: e4 c6 Nf3 d5 exd5 cxd5 Bb5+ Bd7 Qe2 e6
line: e4 c6 Nf3 d5 exd5 cxd5 Bb5+ Bd7 Nc3 e6
line: e4 c6 Bc4 d5 exd5 cxd5 Bb5+ Bd7 Bxd7+ Nxd7 Nf3 Ngf6 O-O e6
line: e4 c6 Bc4 d5 exd5 cxd5 Bb5+ Bd7 Bxd7+ Nxd7 Nf3 Ngf6 d4 e6
line: e4 c6 Bc4 d5 exd5 cxd5 Bb5+ Bd7 Bxd7+ Nxd7 d4 Ngf6
line: e4 c6 Bc4 d5 exd5 cxd5 Bb5+ Bd7 Bxd7+ Nxd7 Nc3 Ngf6
line: e4 c6 Bc4 d5 exd5 cxd5 Bb5+ Bd7 Qe2 e6
line: e4 c6 Bc4 d5 exd5 cxd5 Bb5+ Bd7 Nc3 d4
line: e4 c6 Bc4 d5 exd5 cxd5 Bb3 Nf6 d3 Nc6
line: e4 c6 Bc4 d5 exd5 cxd5 Bb3 Nf6 h3 Nc6
line: e4 c6 f4 d5 e5 Bf5 Nf3 e6 d4
line: e4 c6 f4 d5 Nc3 dxe4 Nxe4 Bf5
line: e4 c6 c4 d5 exd5 cxd5 cxd5 Nf6 Nc3 Nxd5
line: e4 c6 c4 d5 cxd5 cxd5 exd5 Nf6
line: e4 c6 d3 d5 exd5 cxd5 Nf3 Nc6 d4 Bg4
line: e4 c6 d3 d5 exd5 cxd5 Nf3 Nc6 Be2 e5
line: e4 c6 d3 d5 exd5 cxd5 d4 Nc6
line: e4 c6 d3 d5 exd5 cxd5 Nc3 Nc6
line: e4 c6 d3 d5 exd5 cxd5 Be2 Nc6
line: e4 c6 d3 d5 exd5 cxd5 h3 Nc6
line: e4 c6 d3 d5 exd5 cxd5 c3 Nc6
line: e4 c6 d3 d5 exd5 cxd5 g3 Nc6
line: e4 c6 d3 d5 exd5 cxd5 Qf3 Nc6
line: e4 c6 d3 d5 exd5 cxd5 Be3 Nc6
line: e4 c6 d3 d5 exd5 cxd5 f4 Nc6
line: e4 c6 d3 d5 Nd2 e5
line: e4 c6 d3 d5 Nf3 Bg4
line: e4 c6 d3 d5 e5 Bf5
line: e4 c6 d3 d5 f3 e5
line: e4 c6 d3 d5 c3 e5
line: e4 c6 d3 d5 Be2 e5
line: e4 c6 c4 d5 cxd5 cxd5 e5 Bf5
line: e4 c6 f4 d5 e5 Bf5 Nf3 e6 d3 c5
line: e4 c6 Nf3 d5 d3 Bg4
line: e4 c6 Nf3 d5 d4 dxe4 Ng5 Nf6
line: e4 c6 d4 d5 Bd3 dxe4 Bxe4 Nf6
line: e4 c6 d4 d5 Nc3 dxe4 Bc4 Nf6
line: e4 c6 d4 d5 f3 e6 Be3 dxe4 Nd2 exf3
