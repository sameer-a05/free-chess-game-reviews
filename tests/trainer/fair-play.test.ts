// Fair play (plan 2.2): the Opening Trainer is a study page only. Nothing that runs on
// Chess.com or Lichess pages, and nothing in the background worker, may reach trainer code.
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const ROOT = resolve(__dirname, '../..')
const SRC = join(ROOT, 'src')
// WXT path aliases (see .wxt/tsconfig.json): @/ and ~/ are src, @@/ and ~~/ the project root.
const ALIASES: [string, string][] = [['@@/', ROOT], ['~~/', ROOT], ['@/', SRC], ['~/', SRC]]

/** Resolves a project-local import to a file. Package imports return undefined. A local
 *  import that matches no file throws, so the graph can never silently miss an edge. */
function resolveImport(from: string, spec: string): string | undefined {
  let base: string | undefined
  if (spec.startsWith('.')) base = resolve(dirname(from), spec)
  for (const [prefix, dir] of ALIASES) if (!base && spec.startsWith(prefix)) base = join(dir, spec.slice(prefix.length))
  if (!base) return
  const exts = ['.ts', '.tsx', '.js', '.mjs']
  for (const candidate of [base, ...exts.map((e) => base + e), ...exts.map((e) => join(base, 'index' + e))]) {
    if (existsSync(candidate) && /\.(ts|tsx|js|mjs)$/.test(candidate) && !statSync(candidate).isDirectory()) return candidate
  }
  if (/\.(css|json|wasm|png|svg|html|wav)(\?.*)?$/.test(spec)) return
  throw new Error(`fair-play: cannot resolve ${spec} from ${from}`)
}

function graph(entry: string): Set<string> {
  const seen = new Set<string>()
  const stack = [entry]
  while (stack.length) {
    const file = stack.pop()!
    if (seen.has(file)) continue
    seen.add(file)
    const text = readFileSync(file, 'utf8')
    for (const m of text.matchAll(/(?:import|export)[^'"]*?from\s*['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)|import\s+['"]([^'"]+)['"]/g)) {
      const next = resolveImport(file, m[1] ?? m[2] ?? m[3]!)
      if (next) stack.push(next)
    }
  }
  return seen
}

// Content scripts and the background worker, in file form (x.content.ts) or directory form
// (x.content/index.ts), .ts or .tsx.
const ENTRY = /^(?:[\w-]+\.content|content|background)(?:\.tsx?|\/index\.tsx?)$/
const entries = readdirSync(join(SRC, 'entrypoints'), { recursive: true, encoding: 'utf8' })
  .map((name) => name.replace(/\\/g, '/'))
  .filter((name) => ENTRY.test(name))
  .map((name) => join(SRC, 'entrypoints', name))

describe('fair play', () => {
  it('finds the content script and background worker', () => {
    expect(entries.some((e) => e.endsWith('chesscom.content.ts'))).toBe(true)
    expect(entries.some((e) => e.endsWith('background.ts'))).toBe(true)
  })

  it('resolves WXT aliases and rejects unknown local imports', () => {
    expect(resolveImport(join(SRC, 'entrypoints', 'x.ts'), '@/trainer/play')).toBe(join(SRC, 'trainer', 'play.ts'))
    expect(resolveImport(join(SRC, 'entrypoints', 'x.ts'), '~/lib/engine')).toBe(join(SRC, 'lib', 'engine.ts'))
    expect(resolveImport(join(SRC, 'entrypoints', 'x.ts'), 'chess.js')).toBeUndefined()
    expect(() => resolveImport(join(SRC, 'entrypoints', 'x.ts'), './nope-not-here')).toThrow()
  })

  for (const entry of entries) {
    it(`${entry.slice(SRC.length + 1)} never reaches trainer code`, () => {
      const files = [...graph(entry)].map((f) => f.replace(/\\/g, '/'))
      expect(files.length).toBeGreaterThan(2)
      expect(files.filter((f) => /\/trainer\//.test(f) || /trainer/i.test(f.split('/').pop()!))).toEqual([])
      for (const f of files) expect(readFileSync(f, 'utf8')).not.toMatch(/trainer\.html|src\/trainer|\btrainer\.|\btrainer\//)
    })
  }
})
