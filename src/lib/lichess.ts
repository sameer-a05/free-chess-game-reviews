import { REQUEST_TIMEOUT_MS } from './config'
const ended = new Set([
  'mate',
  'resign',
  'stalemate',
  'timeout',
  'draw',
  'outoftime',
  'cheat',
  'variantEnd',
])
export async function exportLichess(id: string) {
  if (!/^[a-zA-Z0-9]{8}$/.test(id)) throw new Error('Invalid Lichess game link.')
  const exportUrl = 'https://lichess.org/game/export/' + id
  const read = async (query: string, accept: string) => {
    const response = await fetch(exportUrl + query, {
      headers: { Accept: accept },
      cache: 'no-store',
      redirect: 'error',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    })
    if (!response.ok)
      throw new Error('Lichess game unavailable (HTTP ' + response.status + '). Please retry later.')
    return response
  }
  // Ask for metadata without moves first. Do not request the scoresheet for an
  // unfinished game, an unknown status, an abandoned game, or a variant.
  const info = await (
    await read('?moves=false&clocks=false&evals=false&opening=false', 'application/json')
  ).json()
  if (info.id !== id || !ended.has(info.status))
    throw new Error('Only finished Lichess games can be reviewed. Retry after the game ends.')
  if (info.variant !== 'standard') throw new Error('Only standard chess is supported.')
  const pgn = await (await read('?clocks=false&evals=false', 'application/x-chess-pgn')).text()
  const header = /^\[GameId "([^"]+)"\]/m.exec(pgn)
  if (header && header[1] !== id) throw new Error('Lichess returned a different game.')
  return { url: 'https://lichess.org/' + id, pgn, timeClass: info.speed }
}
