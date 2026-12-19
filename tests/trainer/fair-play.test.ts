// Fair play (plan 2.2): the Opening Trainer is a study page only. Nothing that runs on
// Chess.com or Lichess pages, and nothing in the background worker, may reach trainer code.
import { readFileSync, existsSync, readdirSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const SRC = resolve(__dirname, '../../src')

function resolveImport(from: string, spec: string): string | undefined {
  if (!spec.startsWith('.')) return
  const base = resolve(dirname(from), spec)
  for (const candidate of [base, base + '.ts', base + '.js', join(base, 'index.ts')]) {
    if (existsSync(candidate) && !candidate.endsWith('/') && /\.(ts|js)$/.test(candidate)) return candidate
  }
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

const entries = readdirSync(join(SRC, 'entrypoints'))
  .filter((name) => /\.content\.ts$|^background\.ts$/.test(name))
  .map((name) => join(SRC, 'entrypoints', name))

describe('fair play', () => {
  it('finds the content script and background worker', () => {
    expect(entries.some((e) => e.endsWith('chesscom.content.ts'))).toBe(true)
    expect(entries.some((e) => e.endsWith('background.ts'))).toBe(true)
  })

  for (const entry of entries) {
    it(`${entry.slice(SRC.length + 1)} never reaches trainer code`, () => {
      const files = [...graph(entry)].map((f) => f.replace(/\\/g, '/'))
      expect(files.length).toBeGreaterThan(2)
      expect(files.filter((f) => /\/trainer\//.test(f) || /trainer/i.test(f.split('/').pop()!))).toEqual([])
      for (const f of files) expect(readFileSync(f, 'utf8')).not.toMatch(/trainer\.html|src\/trainer|\btrainer\./)
    })
  }
})
