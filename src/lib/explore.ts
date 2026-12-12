import { Engine } from './engine'
import { normalize, type Position } from './analysis'
import { DEPTH_QUICK, EXPLORATION_CACHE } from './config'

// This private, short-lived analysis is never written to the game cache or
// counted in the report. Stale searches must not publish into the next position.
export class Explorer {
  private results = new Map<string, Position>()
  private worker?: Engine
  private generation = 0

  lookup(fen: string, game?: Position) {
    const local = this.results.get(fen)
    if (game && (!game.depth || !local || game.depth >= local.depth)) return game
    return local
  }

  cancel() {
    ++this.generation
    this.worker?.dispose()
    this.worker = undefined
  }

  private save(fen: string, pos: Position) {
    if ((this.results.get(fen)?.depth ?? 0) > pos.depth) return
    this.results.delete(fen)
    this.results.set(fen, pos)
    if (this.results.size > EXPLORATION_CACHE) this.results.delete(this.results.keys().next().value!)
  }

  async search(
    requests: { fen: string; depth: number }[],
    refresh: () => void,
    error: (e: unknown) => void,
  ) {
    this.cancel()
    if (!requests.length) return
    const generation = this.generation
    try {
      const engine = (this.worker = new Engine(1))
      for (const { fen, depth } of requests) {
        const result = await engine.analyze(fen, depth, (candidate) => {
          if (generation !== this.generation || candidate.depth !== DEPTH_QUICK) return
          if ((this.results.get(fen)?.depth ?? 0) < candidate.depth) {
            this.save(fen, normalize(candidate, fen))
            refresh()
          }
        })
        if (generation !== this.generation) return
        this.save(fen, normalize(result, fen))
        refresh()
      }
    } catch (e) {
      if (generation === this.generation) error(e)
    } finally {
      if (generation === this.generation) {
        this.worker?.dispose()
        this.worker = undefined
      }
    }
  }
}
