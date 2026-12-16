export const NAME = 'Free Chess Review'
export const POLL_MS = 500
export const RETRY_MS = 2000
export const REQUEST_TIMEOUT_MS = 20000
export const COFFEE_URL: string = ''
export const DISCLAIMER = 'Not affiliated with, endorsed by, or sponsored by Chess.com.'
export const DEPTH_QUICK = 12
export const DEPTH_STANDARD = 18
export const DEPTH_DEEP = 22
export const HASH_MB = 32
export const SEARCH_TIMEOUT_MS = 300000
export const CP_CAP = 1000
export const WIN_K = 0.00368208
export const DROP_LIMITS = { excellent: 2, good: 5, inaccuracy: 10, mistake: 20 } as const
export const MISSED_WIN_FROM = 90
export const MISSED_WIN_TO = 60
export const MISS_TOLERANCE = 5
export const LOST_BELOW = 3
export const WON_ABOVE = 97
export const ACCURACY = { scale: 103.1668, decay: 0.04354, offset: 3.1669, harmonicFloor: 1 } as const
export const CACHE_MAX_GAMES = 200
export const CACHE_VERSION = 3
export const CACHE_BYTES = 9_000_000
export const DEPTHS = { Quick: DEPTH_QUICK, Standard: DEPTH_STANDARD, Deep: DEPTH_DEEP }
export const PRACTICE_MARGIN = 2
export const MULTIPV = 2
export const GREAT_MARGIN = 10
export const PIECE_VALUE = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 } as const
export const OPENING_MOVES = 10
export const ENDGAME_PIECES = 10
export const TIME_CLASS = { estimatedMoves: 40, blitzSeconds: 180, rapidSeconds: 600 } as const
export const AI_ORIGIN = 'https://api.openai.com/*'
export const AI_MODEL = 'gpt-4.1-mini'
export const AI_MAX_OUTPUT = 180
export const ENGINE_THREADS = 2
export const EXPLORATION_CACHE = 128
export const LINE_LENGTH = 5
export const BOARD_ANIMATION_MS = 200
// The content script only renews a URL watch. All tabs share one archive check.
export const AUTO_RENEW_MS = 60_000
export const AUTO_INTERVAL_SECONDS = 30
export const AUTO_GRACE_SECONDS = 10 * 60
export const AUTO_LOOKBACK_SECONDS = 60 * 60
export const AUTO_ARRIVAL_SECONDS = 5 * 60
export const AUTO_RETRY_SECONDS = 2 * 60
export const AUTO_HISTORY_LIMIT = 200
// 1.4 speed (C1, C2, C4). docs/benchmarks/1.4-speed.md has the measurements.
// C2: a primary search that needs more than POSITION_NODES (Standard; Deep gets
// NODE_GROWTH times more per extra ply) is stopped at its deepest completed
// iteration, never below CAP_MIN_DEPTH, and published at that honest depth. Nodes,
// not time, so a position is capped the same way on any machine and under any load.
// POSITION_BUDGET_MS is the same in time (0 = off). A capped first pass can be
// searched again after the main pass with RECHECK_BUDGET_MS (0 = off; M3's
// critical-move recheck covers capped positions instead).
export const POSITION_NODES = 0
export const NODE_GROWTH = 1.5
export const POSITION_BUDGET_MS = 0
export const RECHECK_BUDGET_MS = 0
export const CAP_MIN_DEPTH = 14
// C4: the Great/Brilliant comparison runs on the lane's own engine (warm hash, one
// worker per lane) instead of a second worker per lane.
export const PAIR_ON_LANE = false
// C1: Lichess cloud evaluations (only the position FEN is sent).
export const CLOUD_EVAL_URL = 'https://lichess.org/api/cloud-eval'
export const CLOUD_TIMEOUT_MS = 2500
