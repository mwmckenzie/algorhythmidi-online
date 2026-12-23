/** What a queue run gives back: the files loaded, and those that failed twice. */
interface QueueResult<B> {
  readonly loaded: ReadonlyMap<string, B>
  readonly failed: readonly string[]
}

/**
 * Loads samples a few at a time (milestone 14): smplr's own loader starts every file at once.
 * Each free slot takes the waiting sample with the lowest rank, read at that moment, so a change
 * of song reorders what's left. The limit is read each time a slot frees too: when it drops
 * (Play pressed), the loads in flight finish and the next ones wait for the new limit. A sample
 * that fails is tried once more.
 */
export class SampleQueue<B> {
  private stopped = false
  private readonly pumps = new Set<() => void>()

  constructor(private readonly load: (sample: string) => Promise<B>) {}

  /** No new loads start; runs in progress return what they have. */
  stop(): void {
    this.stopped = true
    this.poke()
  }

  get isStopped(): boolean {
    return this.stopped
  }

  /** The limit may have risen: start what it now allows. */
  poke(): void {
    for (const pump of this.pumps) pump()
  }

  /** Loads `samples`, at most `limit()` at once. */
  run(
    samples: readonly string[],
    limit: () => number,
    rank: (sample: string) => number,
    onLoaded?: (sample: string, buffer: B) => void,
  ): Promise<QueueResult<B>> {
    const waiting = samples.map((sample) => ({ sample, tries: 0 }))
    const loaded = new Map<string, B>()
    const failed: string[] = []
    let active = 0
    return new Promise((resolve) => {
      const next = () => {
        let best = 0
        let bestRank = rank((waiting[0] as { sample: string }).sample)
        for (let i = 1; i < waiting.length; i++) {
          const r = rank((waiting[i] as { sample: string }).sample)
          if (r < bestRank) [best, bestRank] = [i, r]
        }
        return waiting.splice(best, 1)[0] as { sample: string; tries: number }
      }
      const pump = () => {
        while (!this.stopped && waiting.length > 0 && active < Math.max(1, limit())) {
          const item = next()
          active++
          this.load(item.sample).then(
            (buffer) => {
              active--
              if (!this.stopped) {
                loaded.set(item.sample, buffer)
                onLoaded?.(item.sample, buffer)
              }
              pump()
            },
            (error: unknown) => {
              active--
              if (item.tries === 0) waiting.push({ sample: item.sample, tries: 1 })
              else {
                failed.push(item.sample)
                console.error(`Piano sample ${item.sample} failed to load:`, error)
              }
              pump()
            },
          )
        }
        if (active === 0 && (waiting.length === 0 || this.stopped)) {
          this.pumps.delete(pump)
          resolve({ loaded, failed })
        }
      }
      this.pumps.add(pump)
      pump()
    })
  }
}
