// Fixture packs and public-archive records for the games integration tests.
// The players and games are invented; the record shapes follow the Chess.com
// monthly archive and the Lichess user game export (NDJSON).
import { Chess } from 'chess.js'
import type { Color, Pack } from '../../src/trainer/types'

export function example(name: string, color: Color, ...paths: string[]): Pack {
  const pack: Pack = { color, name, id: name.toLowerCase().replace(/\W+/g, '-'), nodes: {} }
  const position = (board: Chess) => board.fen().split(' ').slice(0, 4).join(' ')
  for (const path of paths) {
    const board = new Chess()
    for (const san of path.split(' ')) {
      const node = (pack.nodes[position(board)] ??= { moves: [] })
      const uci = board.move(san).lan
      const next = position(board)
      if (!node.moves.some((e) => e.uci === uci)) node.moves.push({ san, uci, next, tag: 'main', weight: 1 })
      pack.nodes[next] ??= { moves: [] }
    }
  }
  return pack
}

export const vienna = example('Vienna Game', 'w', 'e4 e5 Nc3 Nf6 f4 d5 fxe5 Nxe4 Nf3 Be7 Qe2 Nxc3 dxc3', 'e4 e5 Nc3 Nc6 Bc4 Nf6 d3')
export const alapin = example('Alapin', 'w', 'e4 c5 c3 d5 exd5 Qxd5 d4 Nf6 Nf3 e6 Be2 Be7 O-O O-O')
export const kid = example('King’s Indian Defense', 'b', 'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5', 'Nf3 Nf6 c4 g6')
export const packs = [vienna, alapin, kid]

export const OWNER = 'Fixture_Owner'
const START = 1_765_000_000 // 2025-12-06, Unix seconds.

/** SAN movetext for `1. e4 {[%clk ...]} 1... e5 ...`, as Chess.com writes it. */
function movetext(sans: string[]) {
  return sans
    .map((san, i) => (i % 2 === 0 ? `${i / 2 + 1}. ${san}` : `${(i + 1) / 2}... ${san}`) + ' {[%clk 0:02:59]}')
    .join(' ')
}

export function chesscomGame(id: number, moves: string, ownerColor: Color, rival = 'rival' + id, extra: object = {}) {
  const sans = moves.split(' ')
  const white = ownerColor === 'w' ? OWNER : rival
  const black = ownerColor === 'b' ? OWNER : rival
  const pgn = [
    '[Event "Live Chess"]', '[Site "Chess.com"]', '[Date "2025.12.06"]', '[Round "-"]',
    `[White "${white}"]`, `[Black "${black}"]`, '[Result "1-0"]', '[TimeControl "180"]',
    `[Link "https://www.chess.com/game/live/${id}"]`, '', movetext(sans) + ' 1-0',
  ].join('\n')
  return {
    url: 'https://www.chess.com/game/live/' + id,
    pgn,
    time_control: '180',
    end_time: START + id,
    rated: true,
    time_class: 'blitz',
    rules: 'chess',
    white: { rating: 1500, result: 'win', username: white },
    black: { rating: 1500, result: 'resigned', username: black },
    ...extra,
  }
}

export function lichessRecord(id: string, moves: string, ownerColor: Color, extra: object = {}) {
  const white = ownerColor === 'w' ? OWNER.toLowerCase() : 'lichess_rival'
  const black = ownerColor === 'b' ? OWNER.toLowerCase() : 'lichess_rival'
  return {
    id,
    rated: true,
    variant: 'standard',
    speed: 'rapid',
    perf: 'rapid',
    createdAt: START * 1000,
    lastMoveAt: START * 1000 + 600_000,
    status: 'resign',
    players: {
      white: { user: { name: white, id: white }, rating: 1600 },
      black: { user: { name: black, id: black }, rating: 1600 },
    },
    winner: 'white',
    moves,
    ...extra,
  }
}

export const ndjson = (records: object[]) => records.map((r) => JSON.stringify(r)).join('\n') + '\n'
