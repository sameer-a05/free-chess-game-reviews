import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { isDue, loadHistory, record } from '../../src/trainer/lib'
import { chesscomGames, lichessGame, lichessGames } from '../../src/trainer/games/archives'
import { numbered, reportFor } from '../../src/trainer/games/report'
import { MAX_GAMES, NoAccountError, STORAGE, loadSnapshot, refresh, setLichess } from '../../src/trainer/games/store'
import { memoryStorage } from './logic-fixture'
import { OWNER, chesscomGame, lichessRecord, ndjson, packs } from './games-fixtures'

const chesscom = [
  chesscomGame(101, 'e4 e5 Nc3 Nf6 Bc4 Nxe4', 'w'),
  chesscomGame(102, 'e4 e5 Nc3 Nf6 f4 d5 fxe5 Nxe4 Nf3 Be7 Qe2 Nxc3 dxc3 O-O', 'w'),
  chesscomGame(103, 'e4 e5 Nc3 Bc5 Nf3', 'w'),
  chesscomGame(104, 'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 c6', 'b'),
  chesscomGame(105, 'e4 c5', 'b'),
  chesscomGame(106, 'e4 e6 d4 d5', 'w'),
  chesscomGame(107, 'd4 d5', 'w'),
  chesscomGame(108, 'e4 e5', 'w', 'rival108', { rules: 'chess960' }),
  { ...chesscomGame(109, 'e4 e5', 'w'), white: { username: 'someone' }, pgn: 'x' },
]
const lichess = [
  lichessRecord('abcdefgh', 'e4 c5 c3 d5 exd5 Qxd5 d4 Nc6', 'w'),
  lichessRecord('bcdefghi', 'Nf3 Nf6 g3 g6', 'b'),
  lichessRecord('cdefghij', 'e4 e5', 'w', { variant: 'chess960' }),
  lichessRecord('defghijk', 'e4 e5', 'w', { status: 'aborted' }),
  lichessRecord('efghijkl', 'e5', 'w', { initialFen: 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1' }),
]

const fetchMock = vi.fn<typeof fetch>()
function serve(options: { lichessStatus?: number } = {}) {
  fetchMock.mockImplementation(async (input) => {
    const url = String(input)
    if (url.startsWith('https://api.chess.com/pub/player/fixture_owner/games/2025/12'))
      return Response.json({ games: chesscom })
    if (url.startsWith('https://api.chess.com/pub/player/fixture_owner/games/'))
      return Response.json({ games: [] })
    if (url.startsWith('https://lichess.org/api/games/user/fixture_owner?'))
      return options.lichessStatus
        ? new Response('', { status: options.lichessStatus })
        : new Response(ndjson(lichess) + '{not json\n', { headers: { 'Content-Type': 'application/x-ndjson' } })
    throw new Error('Unexpected request ' + url)
  })
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2025-12-20T12:00:00Z'))
  vi.stubGlobal('fetch', fetchMock.mockReset())
  vi.stubGlobal('navigator', {})
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('public archives', () => {
  it('reads standard Chess.com games of the saved player and finds who left the book', async () => {
    memoryStorage()
    serve()
    const games = await chesscomGames(' ' + OWNER + ' ')
    expect(games.map((g) => [g.id, g.color])).toEqual([
      ['chesscom:107', 'w'], ['chesscom:106', 'w'], ['chesscom:105', 'b'], ['chesscom:104', 'b'],
      ['chesscom:103', 'w'], ['chesscom:102', 'w'], ['chesscom:101', 'w'],
    ])
    const report = reportFor(games, packs)
    const owner = report.owner.map((d) => [d.games[0], numbered(d.path.length, d.played.san), numbered(d.path.length, d.expected!.san)])
    expect(owner).toEqual([['chesscom:104', '6...c6', '6...e5'], ['chesscom:101', '3.Bc4', '3.f4']])
    expect(report.opponents.map((d) => [d.games[0], numbered(d.path.length, d.played.san)])).toEqual([['chesscom:103', '2...Bc5']])
    expect(report.gaps.map((d) => [d.games[0], numbered(d.path.length, d.played.san)])).toEqual([
      ['chesscom:106', '1...e6'], ['chesscom:105', '1.e4'],
    ])
  })

  it('reads the Lichess export, skipping variants, aborted games, set-ups and bad lines', async () => {
    serve()
    const games = await lichessGames(OWNER)
    expect(games.map((g) => [g.id, g.color, g.moves.length])).toEqual([
      ['lichess:abcdefgh', 'w', 8], ['lichess:bcdefghi', 'b', 4],
    ])
    const [url, init] = fetchMock.mock.calls[0]!
    expect(String(url)).toContain('max=100')
    expect(init).toMatchObject({ credentials: 'omit', redirect: 'error', headers: { Accept: 'application/x-ndjson' } })
    const report = reportFor(games, packs)
    expect(report.opponents.map((d) => numbered(d.path.length, d.played.san))).toEqual(['4...Nc6', '2.g3'])
    expect(lichessGame({ ...lichess[0], moves: 'e4 e4' }, OWNER)).toBeUndefined()
    expect(lichessGame(lichess[0]!, 'lichess_rival')?.color).toBe('b')
    await expect(lichessGames('no spaces allowed')).rejects.toThrow('valid Lichess username')
  })
})

describe('refresh', () => {
  it('makes no request and stores nothing without a configured account', async () => {
    const { local } = memoryStorage()
    await expect(refresh(packs)).rejects.toBeInstanceOf(NoAccountError)
    expect(await loadSnapshot()).toEqual({ games: [] })
    expect(fetchMock).not.toHaveBeenCalled()
    expect(local.set).not.toHaveBeenCalled()
  })

  it('adds up per color, caches a username-free snapshot and marks departures due once per game', async () => {
    const { data, local } = memoryStorage()
    serve()
    data.username = OWNER
    await setLichess(OWNER)
    const { report, snapshot, warnings } = await refresh(packs)
    expect(warnings).toEqual([])
    expect(report.coverage).toEqual({
      w: { total: 6, covered: 1, early: 3, outside: 2 },
      b: { total: 3, covered: 0, early: 2, outside: 1 },
    })
    for (const c of Object.values(report.coverage)) expect(c.covered + c.early + c.outside).toBe(c.total)
    expect(snapshot.games).toHaveLength(9)
    expect(JSON.stringify(data[STORAGE]).toLowerCase()).not.toContain('rival')
    expect(report.due.map((d) => d.id)).toEqual(['chesscom:104', 'chesscom:101'])

    const history = await loadHistory()
    const vienna = report.owner.find((d) => d.games.includes('chesscom:101'))!
    expect(isDue(history, vienna.key, 'f2f4')).toBe(true)
    expect(history.seen).toEqual(['chesscom:104', 'chesscom:101'])
    expect(history.attempts).toEqual([])

    // Practising the card moves it into the future; a second refresh does not reset it.
    await record(vienna.key, 'f2f4', true)
    const writes = local.set.mock.calls.length
    await refresh(packs)
    expect(isDue(await loadHistory(), vienna.key, 'f2f4')).toBe(false)
    expect((await loadHistory()).seen).toHaveLength(2)
    // Only the snapshot was written again, not the history.
    expect(local.set.mock.calls.slice(writes).map((call) => Object.keys(call[0] as object))).toEqual([[STORAGE]])
  })

  it('keeps going when one archive fails and bounds the cache', async () => {
    const { data } = memoryStorage()
    serve({ lichessStatus: 429 })
    data.username = OWNER
    data[STORAGE] = {
      lichess: OWNER,
      accounts: { chesscom: OWNER, lichess: OWNER },
      games: Array.from({ length: 300 }, (_, i) => ({ id: 'lichess:old' + i, color: 'w', moves: ['e2e4'], end: i })),
    }
    const { snapshot, warnings } = await refresh(packs)
    expect(warnings).toEqual(['Lichess: Lichess is rate limiting requests. Please try again later.'])
    expect(snapshot.games).toHaveLength(MAX_GAMES)
    expect(snapshot.games[0]!.id).toBe('chesscom:107')
    // A different Chess.com account drops the old account's cached games.
    data.username = 'someone_else'
    fetchMock.mockImplementation(async () => Response.json({ games: [] }))
    const next = await refresh(packs)
    expect(next.snapshot.games.every((g) => g.id.startsWith('lichess:'))).toBe(true)
  })

  it('merges into the snapshot as saved when the archives arrive (another tab may have written)', async () => {
    const { data } = memoryStorage()
    data.username = OWNER
    let release!: () => void
    const gate = new Promise<void>((resolve) => (release = resolve))
    serve()
    const served = fetchMock.getMockImplementation()!
    fetchMock.mockImplementation(async (input, init) => {
      await gate
      return served(input, init)
    })
    const pending = refresh(packs)
    // Another tab saves a Lichess name and a refresh of its own while this one waits.
    await setLichess('other_tab')
    const other = { id: 'chesscom:999', color: 'w' as const, moves: ['e2e4'], end: 1 }
    data[STORAGE] = { ...(data[STORAGE] as object), accounts: { chesscom: OWNER }, games: [other] }
    release()
    const { snapshot } = await pending
    expect(snapshot.lichess).toBe('other_tab')
    expect(snapshot.accounts).toEqual({ chesscom: OWNER })
    expect(snapshot.games.map((g) => g.id)).toContain('chesscom:999')
    expect(snapshot.games.length).toBeGreaterThan(1)
    expect(data[STORAGE]).toEqual(snapshot)
  })

  it('clearing the Lichess name removes its stored games, also while a check is running', async () => {
    const { data } = memoryStorage()
    serve()
    data.username = OWNER
    await setLichess(OWNER)
    const { snapshot } = await refresh(packs)
    const chesscom = snapshot.games.filter((g) => g.id.startsWith('chesscom:'))
    expect(chesscom.length).toBeLessThan(snapshot.games.length)
    const cleared = await setLichess('')
    expect(cleared.accounts).toEqual({ chesscom: OWNER })
    expect(cleared.games).toEqual(chesscom)
    expect(data[STORAGE]).toEqual(cleared)

    await setLichess(OWNER)
    let release!: () => void
    const gate = new Promise<void>((resolve) => (release = resolve))
    const served = fetchMock.getMockImplementation()!
    fetchMock.mockImplementation(async (input, init) => {
      await gate
      return served(input, init)
    })
    const pending = refresh(packs)
    await vi.waitFor(() => expect(fetchMock.mock.calls.length).toBeGreaterThan(2))
    await setLichess('')
    await setLichess('another_name')
    release()
    const after = (await pending).snapshot
    expect(after.lichess).toBe('another_name')
    expect(after.accounts).toEqual({ chesscom: OWNER })
    expect(after.games.every((g) => g.id.startsWith('chesscom:'))).toBe(true)
  })

  it('never attributes another account’s games to the current player before refresh', async () => {
    const { data } = memoryStorage()
    data.username = OWNER
    serve()
    await setLichess(OWNER)
    const { snapshot } = await refresh(packs)
    expect((await setLichess(OWNER.toUpperCase())).games).toEqual(snapshot.games)
    const changed = await setLichess('new_user')
    expect(changed.games).toEqual(snapshot.games.filter((g) => g.id.startsWith('chesscom:')))
    expect(changed.accounts).toEqual({ chesscom: OWNER })
    expect(data[STORAGE]).toEqual(changed)
    data.username = 'another_player'
    const visible = await loadSnapshot()
    expect(visible.games).toEqual([])
    expect(visible.updated).toBeUndefined()
    expect(visible.accounts?.chesscom).toBeUndefined()
  })

  it.each(['chesscom', 'lichess'])('ignores a delayed refresh after a %s account switch', async (site) => {
    const { data } = memoryStorage()
    if (site === 'chesscom') data.username = OWNER
    else await setLichess(OWNER)
    serve()
    const served = fetchMock.getMockImplementation()!
    let release!: () => void
    const gate = new Promise<void>((resolve) => (release = resolve))
    fetchMock.mockImplementation(async (input, init) => {
      await gate
      return served(input, init)
    })
    const pending = refresh(packs)
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalled())
    if (site === 'chesscom') data.username = 'new_user'
    else await setLichess('new_user')
    const latest = {
      ...(site === 'lichess' && { lichess: 'new_user' }),
      accounts: { [site]: 'new_user' },
      games: [{ id: site + ':new', color: 'w', moves: ['e2e4'] }],
      updated: Date.now() + 1,
    }
    data[STORAGE] = latest
    release()
    expect((await pending).snapshot).toEqual(latest)
    expect(data[STORAGE]).toEqual(latest)
    expect((await loadHistory()).seen).toEqual([])
  })

  it('rejects an invalid Lichess name without a request', async () => {
    memoryStorage()
    await expect(setLichess('bad name!')).rejects.toThrow('valid Lichess username')
    expect((await setLichess('')).lichess).toBeUndefined()
    expect(fetchMock).not.toHaveBeenCalled()
  })
})
