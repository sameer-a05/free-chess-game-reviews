// Download the start of the two Lichess database files (CC0) with an HTTP range
// request and decompress what arrived. Only a prefix is needed: the build takes
// puzzles and games in file order. The zstd frame is cut off at the end of the
// range, so the decoder stops with an error after writing everything before it;
// that error is expected, and the last, partial line is dropped.
// node tests/accuracy/build/fetch.mjs [dataDir=tests/accuracy/data]
// Needs curl and a zstd decoder: the `zstd` command, or Python with the
// `zstandard` module (FCR_ZSTD=python to prefer it).
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { ROOT } from '../uci.mjs'

const DOWNLOADS = [
  {
    name: 'puzzles',
    url: 'https://database.lichess.org/lichess_db_puzzle.csv.zst',
    bytes: 6 * 2 ** 20, // of 311,006,374 (file of 1 December 2026)
    out: 'puzzles.csv',
  },
  {
    name: 'games',
    url: 'https://database.lichess.org/standard/lichess_db_standard_rated_2024-01.pgn.zst',
    bytes: 16 * 2 ** 20, // of 32,379,325,271
    out: 'games.pgn',
  },
]

function run(command, args, options = {}) {
  const r = spawnSync(command, args, { stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 2 ** 30, ...options })
  if (r.error) throw r.error
  return r
}

function haveZstd() {
  try {
    return process.env.FCR_ZSTD !== 'python' && run('zstd', ['--version']).status === 0
  } catch {
    return false
  }
}

// Python decoder, run isolated (-I) on the downloaded file, which is passed as an argument.
const PYTHON = `
import sys, zstandard
src, dst = sys.argv[1], sys.argv[2]
with open(src, 'rb') as f, open(dst, 'wb') as out:
    reader = zstandard.ZstdDecompressor(max_window_size=2**31).stream_reader(f)
    try:
        while True:
            chunk = reader.read(1 << 20)
            if not chunk:
                break
            out.write(chunk)
    except zstandard.ZstdError as e:
        print('stopped at the cut-off frame:', e, file=sys.stderr)
`

function decompress(src, dst) {
  if (haveZstd()) {
    // --long=31 allows any window size the file may use. Exit status is non-zero
    // because the input is cut off; the output up to that point is complete.
    const r = run('zstd', ['-d', '-c', '--long=31', src])
    writeFileSync(dst, r.stdout)
    return 'zstd'
  }
  const r = run('python3', ['-I', '-c', PYTHON, src, dst])
  if (r.status !== 0) throw new Error('no zstd decoder: install the zstd command or the Python zstandard module\n' + r.stderr)
  return 'python zstandard'
}

const dir = resolve(process.argv[2] ?? resolve(ROOT, 'tests/accuracy/data'))
mkdirSync(dir, { recursive: true })
for (const d of DOWNLOADS) {
  const part = resolve(dir, d.out + '.zst.part')
  const out = resolve(dir, d.out)
  if (!existsSync(part) || statSync(part).size !== d.bytes) {
    console.error('downloading the first', d.bytes, 'bytes of', d.url)
    const r = run('curl', ['--fail', '--silent', '--show-error', '--location', '-A', 'fcr-accuracy-suite', '-r', '0-' + (d.bytes - 1), '-o', part, d.url], { stdio: 'inherit' })
    if (r.status !== 0) throw new Error('download failed: ' + d.url)
  }
  const tool = decompress(part, out)
  // Drop the partial last line, so every builder only sees whole rows and games.
  const text = readFileSync(out, 'utf8')
  writeFileSync(out, text.slice(0, text.lastIndexOf('\n') + 1))
  console.error(d.name, '->', out, statSync(out).size, 'bytes (' + tool + ')')
}
