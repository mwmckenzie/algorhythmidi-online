import type { ProbeEvent } from './ProbeEvent'

/** Chrome's heap figure, MB, or null where the browser doesn't give one. */
function chromeHeapMB(): number | null {
  const memory = (globalThis.performance as { memory?: { usedJSHeapSize: number } } | undefined)
    ?.memory
  return memory === undefined ? null : Number((memory.usedJSHeapSize / 1048576).toFixed(1))
}

/**
 * Times worker messages and the work inside them on the main thread (milestone 15), for the
 * bench and `?stats=1`. Off, each call costs one check and runs the work as it is.
 */
export class TaskProbe {
  private on = false
  private events: ProbeEvent[] = []
  private depth = 0
  private overflow = 0

  constructor(
    private readonly now: () => number = () => performance.now(),
    private readonly heapMB: () => number | null = chromeHeapMB,
    /** Events kept until take(); beyond it they are counted, not kept. */
    private readonly limit = 20000,
  ) {}

  get enabled(): boolean {
    return this.on
  }

  enable(on: boolean): void {
    this.on = on
  }

  /** The events since the last take(), and how many didn't fit; clears them. */
  take(): { readonly events: readonly ProbeEvent[]; readonly overflow: number } {
    const taken = { events: this.events, overflow: this.overflow }
    this.events = []
    this.overflow = 0
    return taken
  }

  /** Runs a worker's message handler, timed as `worker`'s message of `type`. */
  message<T>(
    worker: string,
    type: string,
    run: () => T,
    extra: { readonly bytes?: number; readonly workerMs?: number } = {},
  ): T {
    if (!this.on) return run()
    return this.timed({ kind: 'message', name: worker, type, ...extra }, run)
  }

  /** Runs `run`, timed as a span named `name`. */
  span<T>(name: string, run: () => T): T {
    if (!this.on) return run()
    return this.timed({ kind: 'span', name }, run)
  }

  private timed<T>(
    what: Pick<ProbeEvent, 'kind' | 'name' | 'type' | 'bytes' | 'workerMs'>,
    run: () => T,
  ): T {
    const heapBefore = this.heapMB()
    const depth = this.depth++
    const at = this.now()
    try {
      return run()
    } finally {
      const ms = this.now() - at
      this.depth = depth
      const heapAfter = heapBefore === null ? null : this.heapMB()
      if (this.events.length >= this.limit) this.overflow++
      else {
        this.events.push({
          ...what,
          at: Number(at.toFixed(2)),
          ms: Number(ms.toFixed(2)),
          ...(heapBefore === null ? {} : { heapBeforeMB: heapBefore }),
          ...(heapAfter === null ? {} : { heapAfterMB: heapAfter }),
          depth,
        })
      }
    }
  }
}
