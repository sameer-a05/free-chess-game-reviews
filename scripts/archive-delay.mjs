// Measure how long Chess.com takes to publish a finished game in the public
// monthly archive. Network only, no engine, no live game data: it reads the same
// public archive endpoint the extension polls, for players who are playing now.
//
// node scripts/archive-delay.mjs [minutes=30] [user1,user2,...]
//
// Without a user list it picks streamers that the public /pub/streamers endpoint
// marks live and keeps those whose newest archived game ended in the last 20
// minutes. Requests are strictly sequential with a pause between them.
//
// Chess.com does not publish when a game entered the archive, only `end_time`.
// For every game that appears while we watch, the publication delay lies between
// (previous poll of that player - end_time) and (first poll that saw it - end_time).
// Each line of output is one game: {endTime, lowerMs, upperMs, fetchMs, bytes}.
const minutes = Number(process.argv[2] || 30)
const headers = { 'user-agent': 'free-chess-review-benchmark (public archive timing)' }
const pause = (ms) => new Promise((r) => setTimeout(r, ms))

async function get(url) {
  const started = Date.now()
  const response = await fetch(url, { headers, cache: 'no-store' })
  if (response.status === 429) {
    console.error('429 from Chess.com, backing off 60 s')
    await pause(60000)
    return null
  }
  if (!response.ok) return null
  const text = await response.text()
  return { json: JSON.parse(text), fetchMs: Date.now() - started, bytes: text.length }
}

function month() {
  const now = new Date()
  return now.getUTCFullYear() + '/' + String(now.getUTCMonth() + 1).padStart(2, '0')
}

let users = process.argv[3]?.toLowerCase().split(',')
if (!users) {
  const streamers = (await get('https://api.chess.com/pub/streamers'))?.json?.streamers ?? []
  users = streamers.filter((s) => s.is_live).map((s) => s.username.toLowerCase())
}
const watched = new Map()
const fetches = []
const nowS = () => Date.now() / 1000
for (const user of users) {
  await pause(1500)
  const result = await get(`https://api.chess.com/pub/player/${user}/games/${month()}`)
  const games = result?.json?.games ?? []
  const newest = Math.max(0, ...games.map((g) => g.end_time || 0))
  console.error(user, games.length, 'games, newest ended', Math.round(nowS() - newest), 's ago')
  if (nowS() - newest < 20 * 60)
    watched.set(user, { seen: new Set(games.map((g) => g.url)), lastPoll: Date.now() })
}
console.error('Watching', [...watched.keys()].join(', ') || 'nobody')
const stop = Date.now() + minutes * 60000
while (watched.size && Date.now() < stop) {
  for (const [user, state] of watched) {
    await pause(2500)
    const polled = Date.now()
    const result = await get(`https://api.chess.com/pub/player/${user}/games/${month()}`)
    if (!result) continue
    fetches.push({ user, fetchMs: result.fetchMs, bytes: result.bytes })
    for (const game of result.json.games ?? []) {
      if (state.seen.has(game.url)) continue
      state.seen.add(game.url)
      const end = game.end_time * 1000
      console.log(
        JSON.stringify({
          user,
          timeClass: game.time_class,
          endTime: new Date(end).toISOString(),
          lowerMs: Math.max(0, state.lastPoll - end),
          upperMs: polled + result.fetchMs - end,
          fetchMs: result.fetchMs,
          bytes: result.bytes,
        }),
      )
    }
    state.lastPoll = polled
  }
}
console.log(JSON.stringify({ type: 'fetches', fetches }))
