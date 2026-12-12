import { mkdirSync, copyFileSync } from 'node:fs'
mkdirSync('public/stockfish', { recursive: true })
for (const mode of ['-single', ''])
  for (const ext of ['js', 'wasm']) {
    const file = 'stockfish-19-lite' + mode + '.' + ext
    copyFileSync('node_modules/stockfish/bin/' + file, 'public/stockfish/' + file)
  }
for (const file of ['LICENSE', 'THIRD_PARTY.md']) copyFileSync(file, 'public/' + file)
