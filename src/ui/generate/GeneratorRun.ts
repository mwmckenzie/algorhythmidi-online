import type { GeneratedSong } from '@/core/generate/GeneratedSong'

import type { GeneratorReply, GeneratorRequest } from './GeneratorWorkerMessage'

/** One song being written, in a worker of its own, so it can be stopped at any moment. */
export class GeneratorRun {
  readonly result: Promise<GeneratedSong>
  private readonly worker: Worker
  private stopped: (error: Error) => void = () => undefined

  constructor(request: GeneratorRequest) {
    this.worker = new Worker(new URL('./generatorWorker.ts', import.meta.url), { type: 'module' })
    this.result = new Promise<GeneratedSong>((resolve, reject) => {
      this.stopped = reject
      this.worker.onmessage = ({ data }: MessageEvent<GeneratorReply>) => {
        if ('error' in data) reject(new Error(data.error))
        else resolve(data.song)
      }
      this.worker.onerror = () => reject(new Error("The generator couldn't run in this browser"))
    }).finally(() => this.worker.terminate())
    this.worker.postMessage(request)
  }

  stop(): void {
    this.stopped(new Error('Stopped'))
  }
}
