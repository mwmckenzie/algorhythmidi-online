/**
 * One thing the task probe timed (milestone 15): a worker's message handler, or a span of work
 * inside one (or anywhere else on the main thread).
 */
export interface ProbeEvent {
  readonly kind: 'message' | 'span'
  /** The worker (`ticker`, `hands`, `cages`) for a message; the span's name for a span. */
  readonly name: string
  /** A message's type: what was asked for (`tick`, `cages`, `detect` …). */
  readonly type?: string
  /** performance.now() when it started, ms. */
  readonly at: number
  /** How long it ran on the main thread, ms (a message: its handler, not the microtasks after). */
  readonly ms: number
  /** The message's size, bytes (as JSON for objects, as the worker measured it), where known. */
  readonly bytes?: number
  /** How long the worker spent on it before replying, ms, where known. */
  readonly workerMs?: number
  /** The JS heap before and after, MB (Chrome only; rounded on Android). */
  readonly heapBeforeMB?: number
  readonly heapAfterMB?: number
  /** 0 at the top; a span inside a message (or another span) is 1 or deeper. */
  readonly depth: number
}
