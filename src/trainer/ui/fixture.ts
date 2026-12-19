// TEST FIXTURE ONLY. A tiny Alapin-shaped pack for developing and testing the trainer page
// before the real packs are built. The page loads it (as a separate chunk) only when no
// bundled pack exists AND chrome.storage.local has `trainer.fixture.v1: true`, which only
// the Playwright tests set. It is never shown next to real packs. Text here is original.
import { Chess } from 'chess.js'
import type { Pack, Tag } from '../types'

/** [SAN, idea] for owner moves, [SAN, sample count] for opponent replies. */
type Step = [string, string | number]

const lines: { tag: Tag; moves: Step[]; plan: string }[] = [
  {
    tag: 'main',
    moves: [
      ['e4', 'Claims the center and opens lines for the queen and the light bishop.'],
      ['c5', 9000],
      ['c3', 'Gets ready for d4, so a pawn can take back on d4 and keep two center pawns.'],
      ['d5', 3100],
      ['exd5', 'Trades so Black has to recapture with the queen, which can be hit later.'],
      ['Qxd5', 2900],
      ['d4', 'Builds the center now that the queen stands in the middle of the board.'],
      ['Nf6', 1700],
      ['Nf3', 'Develops toward the center and guards d4 a second time.'],
    ],
    plan: 'Typical isolated pawn play after a later cxd4: develop Be2 and O-O, then use the open c- and e-files and the outpost on e5.',
  },
  {
    tag: 'sideline',
    moves: [
      ['e4', ''],
      ['c5', 0],
      ['c3', ''],
      ['d5', 0],
      ['exd5', ''],
      ['Qxd5', 0],
      ['d4', ''],
      ['Nc6', 900],
      ['Nf3', 'Develops and protects d4 again before Black can add more pressure.'],
    ],
    plan: 'Finish development with Be2 and O-O. If Black takes on d4, recapture with the c-pawn and play against the queen in the center.',
  },
  {
    tag: 'main',
    moves: [
      ['e4', ''],
      ['c5', 0],
      ['c3', ''],
      ['Nf6', 2600],
      ['e5', 'Pushes the knight away and gains space before Black is ready.'],
      ['Nd5', 2400],
      ['d4', 'Adds a second center pawn, so the e5 pawn has support.'],
      ['cxd4', 1500],
      ['Nf3', 'Develops first and leaves the recapture on d4 for the next move.'],
    ],
    plan: 'Take back on d4 with the c-pawn, place the light bishop on c4 or d3 and use the extra space on the kingside.',
  },
  {
    tag: 'sideline',
    moves: [
      ['e4', ''],
      ['c5', 0],
      ['c3', ''],
      ['e6', 1400],
      ['d4', 'Takes the full center while Black spends time on a quiet pawn move.'],
      ['d5', 900],
      ['e5', 'Closes the center, reaching a French Advance structure with an extra space edge.'],
    ],
    plan: 'A French Advance structure: support d4 with Nf3 and Bd3, castle short and look for kingside play while Black aims at d4.',
  },
]

function build(): Pack {
  const pack: Pack = { id: 'fixture', name: 'Test fixture: Alapin sample', color: 'w', nodes: {} }
  const key = (fen: string) => fen.split(' ').slice(0, 4).join(' ')
  for (const { tag, moves, plan } of lines) {
    const board = new Chess()
    for (const [san, extra] of moves) {
      const before = key(board.fen())
      const owner = board.turn() === pack.color
      const move = board.move(san)
      const node = (pack.nodes[before] ??= { moves: [] })
      let edge = node.moves.find((e) => e.uci === move.lan)
      if (!edge) {
        edge = { uci: move.lan, san: move.san, next: key(board.fen()), tag, weight: 0 }
        node.moves.push(edge)
      }
      if (owner && typeof extra === 'string' && extra) edge.idea = extra
      if (!owner && typeof extra === 'number' && extra) edge.weight = extra
    }
    pack.nodes[key(board.fen())] = { moves: [], plan }
  }
  return pack
}

export const fixturePack: Pack = build()
