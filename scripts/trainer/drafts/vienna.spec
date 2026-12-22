[Event "Opening Trainer: Vienna"]
[PackId "vienna"]
[PackName "Vienna Game"]
[PackColor "w"]
[Scope "e2e4 e7e5"]
; White repertoire against 1...e5 with 2.Nc3: the Vienna Gambit 3.f4 against 2...Nf6, 3.Bc4
; against 2...Nc6, and a quick d4 or Nf3 against the rest. Comments after White moves are the
; idea of the move; {Plan: ...} comments describe the position at the end of a line. Lines that
; reach a position covered elsewhere stop there (transpositions merge).
min 60
maxply 18
main: e4 e5 Nc3 Nf6 f4 d5 fxe5 Nxe4 Nf3 Be7 d4 O-O Bd3 f5 exf6 Bxf6 O-O Nc6 +7
main: e4 e5 Nc3 Nf6 f4 exf4 e5 Ng8 Nf3 +12
main: e4 e5 Nc3 Nf6 f4 d6 Nf3 +12
main: e4 e5 Nc3 Nc6 Bc4 Nf6 d3 Bc5 f4 d6 Nf3 +10
main: e4 e5 Nc3 Nc6 Bc4 Nf6 d3 Bb4 +11
main: e4 e5 Nc3 Bc5 Nf3 d6 d4 exd4 Nxd4 +10
main: e4 e5 Nc3 d6 d4 exd4 Qxd4 Nc6 +11
main: e4 e5 Nc3 Bb4 Nf3 +12
trap: e4 e5 Nc3 Nf6 f4 | Nc6 fxe5 Nxe5 d4 Nc6 e5
trap: e4 e5 Nc3 Nf6 f4 exf4 e5 | Qe7 Qe2 Ng8 Nf3 +4
