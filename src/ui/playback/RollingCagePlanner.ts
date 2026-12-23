import type { RollingSettings } from '@/core/cages/rolling/RollingSettings'
import type { RollingCageBuild } from '@/engine/model/RollingCageBuild'

import { HandsWorkerClient } from '../hands/HandsWorkerClient'
import { cagePlanInput } from './cagePlanInput'
import type { LoadedSong } from './LoadedSong'
import { songCageKey } from './songCageKey'

/** Builds kept: a few songs, settings and loops (a dense song's is about 1.3 MB). */
const BUILDS_KEPT = 8

/**
 * Builds a loaded song's rolling hand cages in a worker of its own (milestone 11.5; built to
 * draw there since milestone 15), so a build never waits behind the library's background hand
 * detection. Builds are kept by what they depend on (the song's file, its hands and override,
 * the planner settings, the loop region), not by the loaded song: a song loaded again, another
 * look or quality, or a seek never plans again.
 */
export class RollingCagePlanner {
  private readonly worker = new HandsWorkerClient('cages')
  private readonly builds = new Map<string, Promise<RollingCageBuild>>()
  /** Each loaded song's key, made once (it reads every note). */
  private readonly songKeys = new WeakMap<LoadedSong, string>()

  /** The song's cages, or with `region` a loop's plan spliced into the song's. */
  build(
    loaded: LoadedSong,
    settings: RollingSettings,
    region: { readonly startTick: number; readonly endTick: number } | null = null,
  ): Promise<RollingCageBuild> {
    let song = this.songKeys.get(loaded)
    if (song === undefined) {
      song = songCageKey(loaded)
      this.songKeys.set(loaded, song)
    }
    const planKey = [
      song,
      settings.comfortSpan,
      settings.maxStretch,
      settings.balance,
      settings.minWidth,
    ].join()
    const key = [planKey, region?.startTick ?? '', region?.endTick ?? ''].join()
    let build = this.builds.get(key)
    if (build === undefined) {
      build = this.worker.buildCages(planKey, cagePlanInput(loaded, settings), region)
      // A failed build isn't kept: the next ask tries again.
      build.catch(() => {
        if (this.builds.get(key) === build) this.builds.delete(key)
      })
      if (this.builds.size >= BUILDS_KEPT) {
        const oldest = this.builds.keys().next().value
        if (oldest !== undefined) this.builds.delete(oldest)
      }
    } else this.builds.delete(key)
    // Most recent last.
    this.builds.set(key, build)
    return build
  }
}
