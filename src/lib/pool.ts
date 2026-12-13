// Keep one logical core available to Chrome. For background reviews, use a
// bounded set of single-threaded searches instead of a thread pool per position.
// Each lane runs a primary and a comparison worker, about 145 MB together with
// the Lite build. All of them close when the review finishes.
export const MAX_WORKERS = 6
const CHUNK_SIZE = 3

/** Lanes by logical cores, capped by Chrome's approximate device memory in GB
 * (navigator.deviceMemory reports at most 8): 6 lanes at 8 GB or more, 4 below
 * that or when unknown, and 2 at 4 GB or less. */
export function workerCount(cores: number, count: number, requested?: number, memoryGb?: number) {
  const target = requested ?? cores - 1
  const limit = Number.isFinite(target) ? Math.floor(target) : 1
  const ceiling =
    requested !== undefined
      ? MAX_WORKERS
      : !memoryGb || !Number.isFinite(memoryGb)
        ? 4
        : memoryGb >= 8
          ? MAX_WORKERS
          : memoryGb <= 4
            ? 2
            : 4
  return Math.max(1, Math.min(ceiling, limit, Math.ceil(count / CHUNK_SIZE)))
}

/** A worker takes a run of neighboring positions to reuse its transposition
 * table. A new selection can preempt any unstarted position, even in a chunk
 * that was already assigned. There is no need to stop an active search. */
export class PositionQueue {
  private next = 0
  private selected: number[] = []
  private started: Uint8Array

  constructor(private count: number) {
    this.started = new Uint8Array(count)
  }

  prioritize = (index: number) => {
    if (!Number.isInteger(index) || index < 0 || index >= this.count) return
    // Grading a move requires its before and after positions.
    this.selected = index ? [index - 1, index] : [0]
  }

  async run(search: (index: number) => Promise<void>) {
    let cursor = 0,
      end = 0
    while (true) {
      let index = this.selected.shift()
      if (index === undefined) {
        if (cursor === end) {
          if (this.next >= this.count) return
          cursor = this.next
          this.next = end = Math.min(this.count, cursor + CHUNK_SIZE)
        }
        index = cursor++
      }
      if (this.started[index]) continue
      this.started[index] = 1
      await search(index)
    }
  }
}
