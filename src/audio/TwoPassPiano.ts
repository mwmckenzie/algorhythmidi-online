import type { SmplrPreset } from 'smplr'

import { keepSamples, presetSamples } from './firstPassPreset'
import type { PianoInstrument } from './PianoInstrument'
import type { SampleProgress } from './SampleProgress'
import { SampleQueue } from './SampleQueue'
import { sampleRank } from './sampleRank'
import type { SampleStage } from './SampleStage'

interface TwoPassOptions<B> {
  /** The whole piano. */
  readonly full: SmplrPreset
  /** Its first pass: a subset of `full`'s samples (firstPassPreset). */
  readonly first: SmplrPreset
  /** Fetches and decodes one sample. */
  readonly load: (sample: string) => Promise<B>
  /** How many second-pass samples load at once, read as each slot frees (decodeLimit); the first pass loads all at once. */
  readonly limit: () => number
  /** Makes every instrument from the first pass's buffers; resolves once they're all ready. */
  readonly instruments: (
    preset: SmplrPreset,
    buffers: ReadonlyMap<string, B>,
  ) => Promise<readonly PianoInstrument<B>[]>
  /**
   * The second pass waits for this (the song open, so it doesn't compete with reading it);
   * absent, it starts once the first pass is in.
   */
  readonly secondPassAfter?: Promise<void>
  readonly onProgress?: (progress: SampleProgress) => void
}

/**
 * The piano in two passes (milestone 14, brief decision 141). The first pass's samples load all
 * at once and every instrument is made from them; then the rest load a few at a time, the song's
 * keys first; once every buffer is in, each instrument is re-pointed at the full preset in place.
 * Notes already sounding keep the first-pass buffer they started with: nothing is stopped,
 * disconnected or started again. A second-pass sample that fails twice leaves the first pass on.
 */
export class TwoPassPiano<B> {
  readonly firstPass: Promise<void>
  /** True once the full piano plays; false if it never will (a failure, stopped). */
  readonly full: Promise<boolean>
  private stageNow: SampleStage = 'loading'
  private range: { readonly low: number; readonly high: number } | null = null
  private readonly queue: SampleQueue<B>
  private readonly buffers = new Map<string, B>()
  private firstBuffers: ReadonlyMap<string, B> = new Map()
  private firstUsed: SmplrPreset
  private pianos: readonly PianoInstrument<B>[] = []
  private secondPass: Promise<boolean> | null = null

  constructor(private readonly options: TwoPassOptions<B>) {
    this.queue = new SampleQueue(options.load)
    this.firstUsed = options.first
    let resolveFirst = () => {}
    let rejectFirst: (e: unknown) => void = () => {}
    this.firstPass = new Promise<void>((resolve, reject) => {
      resolveFirst = resolve
      rejectFirst = reject
    })
    this.full = this.run(resolveFirst, rejectFirst)
  }

  get stage(): SampleStage {
    return this.stageNow
  }

  /** The song's key range, so its samples load first (from the next pick on). */
  setRange(low: number, high: number): void {
    this.range = { low, high }
  }

  /** The limit may have changed (a song started or stopped): the queue reads it again. */
  limitChanged(): void {
    this.queue.poke()
  }

  /** No new loads start, and no swap happens. */
  stop(): void {
    this.queue.stop()
  }

  /**
   * The bench's "second pass" cells (milestone 14): back to the first pass in place, then the
   * second pass again, so frame times can be measured while it loads. False if the full piano
   * wasn't playing.
   */
  async reloadSecondPass(): Promise<boolean> {
    if (this.stageNow !== 'full') return false
    for (const sample of this.buffers.keys()) {
      if (!this.firstBuffers.has(sample)) this.buffers.delete(sample)
    }
    this.stageNow = 'basic'
    await Promise.all(this.pianos.map((p) => p.repoint(this.firstUsed, this.firstBuffers)))
    return this.loadSecondPass()
  }

  private async run(resolveFirst: () => void, rejectFirst: (e: unknown) => void): Promise<boolean> {
    const { first } = this.options
    const names = presetSamples(first)
    const rank = sampleRank(this.options.full, () => this.range)
    let loaded = 0
    this.report(0, names.length)
    try {
      const result = await this.queue.run(
        names,
        () => names.length,
        rank,
        () => this.report(++loaded, names.length),
      )
      if (this.queue.isStopped) {
        resolveFirst()
        return false
      }
      if (result.loaded.size === 0) throw new Error('no piano sample could be loaded')
      for (const [sample, buffer] of result.loaded) this.buffers.set(sample, buffer)
      this.firstBuffers = new Map(result.loaded)
      // A file that failed twice: its neighbours stretch over its keys.
      if (result.failed.length > 0)
        this.firstUsed = keepSamples(first, new Set(result.loaded.keys()))
      this.pianos = await this.options.instruments(this.firstUsed, this.firstBuffers)
    } catch (error) {
      rejectFirst(error)
      return false
    }
    this.stageNow = 'basic'
    resolveFirst()
    if (this.queue.isStopped) {
      this.report(0, 0)
      return false
    }
    this.report(0, presetSamples(this.options.full).length - this.buffers.size)
    await this.options.secondPassAfter
    if (this.queue.isStopped) return false
    return this.loadSecondPass()
  }

  private loadSecondPass(): Promise<boolean> {
    this.secondPass ??= this.secondPassNow().finally(() => (this.secondPass = null))
    return this.secondPass
  }

  private async secondPassNow(): Promise<boolean> {
    const rest = presetSamples(this.options.full).filter((s) => !this.buffers.has(s))
    const rank = sampleRank(this.options.full, () => this.range)
    let loaded = 0
    this.report(0, rest.length)
    const result = await this.queue.run(rest, this.options.limit, rank, (sample, buffer) => {
      this.buffers.set(sample, buffer)
      this.report(++loaded, rest.length)
    })
    if (this.queue.isStopped || result.failed.length > 0) return false
    // Every instrument in the same task: each commits a few microtasks later, all before the
    // scheduler's next tick, so no note is matched against a mix of the two.
    await Promise.all(this.pianos.map((p) => p.repoint(this.options.full, this.buffers)))
    if (this.queue.isStopped) return false
    this.stageNow = 'full'
    this.report(rest.length, rest.length)
    return true
  }

  private report(loaded: number, total: number): void {
    this.options.onProgress?.({ stage: this.stageNow, loaded, total })
  }
}
