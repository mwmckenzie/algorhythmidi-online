import type { EngineSong } from './EngineSong'

/**
 * A song's engine parts being built ahead of showing them (Engine.prepareSong, milestone 11
 * Phase 4): the playlist seam spreads the work over the frames before it.
 */
export interface SongBuild {
  readonly song: EngineSong
  readonly done: boolean
  /**
   * One step of the build; true once all of it is built. 'later': nothing to do until a later
   * idle period (waiting on something), so the caller doesn't spin.
   */
  step(): boolean | 'later'
  /** Lets go of what was built, for a build that won't be shown. */
  discard(): void
}
