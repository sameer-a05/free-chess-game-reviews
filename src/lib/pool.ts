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
      ? Math.max(MAX_WORKERS, limit)
      : !memoryGb || !Number.isFinite(memoryGb)
        ? 4
        : memoryGb >= 8
          ? MAX_WORKERS
          : memoryGb <= 4
            ? 2
            : 4
  return Math.max(1, Math.min(ceiling, limit, Math.ceil(count / CHUNK_SIZE)))
}

export type Job = { index: number; recheck: boolean }

/** A worker takes a run of neighboring positions to reuse its transposition
 * table. A new selection can preempt any unstarted position, even in a chunk
 * that was already assigned. There is no need to stop an active search.
 *
 * Priorities, highest first (V14_CONTRACTS §1): the player's selected move,
 * front-to-back main analysis, then deferred rechecks of positions that the
 * per-position budget stopped early. Positions filled elsewhere (the Lichess
 * cloud) are marked finished and skipped. `reserve(n)` holds back up to n lanes
 * from starting new jobs, but at least one lane always keeps working. */
export class PositionQueue {
  private next = 0
  private selected: number[] = []
  private started: Uint8Array
  private finished: Uint8Array
  private deferred: number[] = []
  private reserved = 0
  private busy = 0
  private live = 0
  private closed = false
  private wakeAll?: () => void
  private changed = new Promise<void>((resolve) => (this.wakeAll = resolve))

  /** `steal`: once every chunk is assigned, an idle lane takes the earliest
   * position another lane has not started yet (default on; off for benchmarks). */
  constructor(
    private count: number,
    private steal = true,
  ) {
    this.started = new Uint8Array(count)
    this.finished = new Uint8Array(count)
  }

  private wake() {
    this.wakeAll?.()
    this.changed = new Promise<void>((resolve) => (this.wakeAll = resolve))
  }

  prioritize = (index: number) => {
    if (!Number.isInteger(index) || index < 0 || index >= this.count) return
    // Grading a move requires its before and after positions.
    this.selected = index ? [index - 1, index] : [0]
    this.wake()
  }

  /** Hold back up to `lanes` lanes from starting new jobs. reserve(0) releases. */
  reserve = (lanes: number) => {
    this.reserved = Number.isFinite(lanes) ? Math.max(0, Math.floor(lanes)) : 0
    this.wake()
  }

  /** A final result arrived (from a lane or the cloud). */
  finish(index: number) {
    this.finished[index] = this.started[index] = 1
    this.deferred = this.deferred.filter((i) => i !== index)
    this.wake()
  }

  isFinished(index: number) {
    return Boolean(this.finished[index])
  }

  /** A started position needs another, lower-priority pass before it is final. */
  defer(index: number) {
    if (!this.finished[index] && !this.deferred.includes(index)) this.deferred.push(index)
    this.wake()
  }

  /** Positions waiting for a deferred recheck, in the order they were deferred. */
  pending() {
    return [...this.deferred]
  }

  close() {
    this.closed = true
    this.wake()
  }

  private take(lane: { cursor: number; end: number }): Job | 'wait' | undefined {
    if (this.closed) return
    const active = this.live - Math.min(this.reserved, this.live - 1)
    if (this.busy >= active) return 'wait'
    for (let index; (index = this.selected.shift()) !== undefined; ) {
      if (!this.started[index]) {
        this.started[index] = 1
        return { index, recheck: false }
      }
      const deferred = this.deferred.indexOf(index)
      if (deferred >= 0) {
        this.deferred.splice(deferred, 1)
        return { index, recheck: true }
      }
    }
    while (true) {
      if (lane.cursor === lane.end) {
        if (this.next >= this.count) break
        lane.cursor = this.next
        this.next = lane.end = Math.min(this.count, lane.cursor + CHUNK_SIZE)
      }
      const index = lane.cursor++
      if (this.started[index]) continue
      this.started[index] = 1
      return { index, recheck: false }
    }
    // Every chunk is assigned. Rather than idle while positions wait behind a
    // slow search in another lane's chunk, take the earliest one not started.
    if (this.steal)
      for (let index = 0; index < this.count; index++)
        if (!this.started[index]) {
          this.started[index] = 1
          return { index, recheck: false }
        }
    const index = this.deferred.shift()
    if (index !== undefined) return { index, recheck: true }
    // Another lane may still defer a position it is searching; it will pick
    // that up itself. Nothing is left for this lane.
  }

  async run(search: (job: Job) => Promise<void>) {
    this.live++
    const lane = { cursor: 0, end: 0 }
    try {
      while (true) {
        const job = this.take(lane)
        if (job === 'wait') {
          await this.changed
          continue
        }
        if (!job) return
        this.busy++
        try {
          await search(job)
        } finally {
          this.busy--
          this.wake()
        }
      }
    } finally {
      this.live--
      this.wake()
    }
  }
}
