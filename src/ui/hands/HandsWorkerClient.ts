import type { CagePlanInput } from '@/core/cages/rolling/CagePlanInput'
import type { HandExportOptions } from '@/core/hands/applyHandAssignment'
import type { CachedHands } from '@/core/hands/CachedHands'
import type { DetectedHands } from '@/core/hands/DetectedHands'
import type { HandReview } from '@/core/hands/HandReview'
import type { HandSettings } from '@/core/hands/HandSettings'
import { probe } from '@/core/probe/probe'
import type { SongMeter } from '@/core/timing/SongMeter'
import type { RollingCageBuild } from '@/engine/model/RollingCageBuild'

import type { HandsReply, HandsRequest, HandsResult } from './HandsWorkerMessage'

interface Waiting {
  readonly request: HandsRequest
  readonly resolve: (result: HandsResult) => void
  readonly reject: (error: Error) => void
}

/** Runs hand detection, splits and cage plans in a worker, started on first use; without one, here. */
export class HandsWorkerClient {
  private worker: Worker | null = null
  private failed = false
  private nextId = 1
  private readonly waiting = new Map<number, Waiting>()

  /** `name`: which worker this is, in the task probe (milestone 15): `hands` or `cages`. */
  constructor(private readonly name = 'hands') {}

  detect(bytes: Uint8Array, algorithm: string): Promise<DetectedHands> {
    return this.ask({ kind: 'detect', bytes, algorithm }) as Promise<DetectedHands>
  }

  resolve(bytes: Uint8Array, settings: HandSettings): Promise<CachedHands> {
    return this.ask({ kind: 'resolve', bytes, settings }) as Promise<CachedHands>
  }

  review(bytes: Uint8Array, settings: HandSettings, meter: SongMeter): Promise<HandReview> {
    return this.ask({ kind: 'review', bytes, settings, meter }) as Promise<HandReview>
  }

  export(
    bytes: Uint8Array,
    settings: HandSettings,
    options: HandExportOptions,
  ): Promise<Uint8Array> {
    return this.ask({ kind: 'export', bytes, settings, options }) as Promise<Uint8Array>
  }

  /**
   * A song's rolling hand cages, built to draw (milestone 15): planned, the loop's spliced in,
   * quads packed, all in the worker. A dense song's plan takes seconds on a tablet.
   */
  buildCages(
    key: string,
    input: CagePlanInput,
    region: { readonly startTick: number; readonly endTick: number } | null,
  ): Promise<RollingCageBuild> {
    return this.ask({ kind: 'cageBuild', key, input, region }) as Promise<RollingCageBuild>
  }

  private ask(request: HandsRequest): Promise<HandsResult> {
    return new Promise((resolve, reject) => {
      const job: Waiting = { request, resolve, reject }
      const worker = this.start()
      if (worker === null) {
        void this.runHere(job)
        return
      }
      const id = this.nextId++
      this.waiting.set(id, job)
      worker.postMessage({ id, measure: probe.enabled, ...request })
    })
  }

  private start(): Worker | null {
    if (this.worker !== null || this.failed) return this.worker
    try {
      const worker = new Worker(new URL('./handsWorker.ts', import.meta.url), { type: 'module' })
      worker.onmessage = (event: MessageEvent<HandsReply>) => this.receive(event.data)
      // The worker itself couldn't load or run: do its work here instead.
      worker.onerror = () => this.giveUp()
      this.worker = worker
    } catch {
      this.failed = true
    }
    return this.worker
  }

  /** A reply, timed for the bench and ?stats=1 (milestone 15) with what it answers. */
  private receive(reply: HandsReply): void {
    const type = this.waiting.get(reply.id)?.request.kind ?? 'unknown'
    probe.message(this.name, type, () => this.settle(reply), {
      ...(reply.bytes === undefined ? {} : { bytes: reply.bytes }),
      ...(reply.workerMs === undefined ? {} : { workerMs: reply.workerMs }),
    })
  }

  private settle(reply: HandsReply): void {
    const job = this.waiting.get(reply.id)
    this.waiting.delete(reply.id)
    if ('error' in reply) job?.reject(new Error(reply.error))
    else job?.resolve(reply.result)
  }

  private giveUp(): void {
    this.failed = true
    this.worker?.terminate()
    this.worker = null
    const jobs = [...this.waiting.values()]
    this.waiting.clear()
    for (const job of jobs) void this.runHere(job)
  }

  private async runHere({ request, resolve, reject }: Waiting): Promise<void> {
    try {
      const { answerHandsRequest } = await import('./answerHandsRequest')
      resolve(answerHandsRequest(request))
    } catch (e) {
      reject(e instanceof Error ? e : new Error(String(e)))
    }
  }
}
