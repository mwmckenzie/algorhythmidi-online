/**
 * The playhead, read every frame by what moves with it (the timeline's thumb, the overview strip).
 * Getters, not values: the view that passes it on doesn't read them, so it doesn't render each
 * frame for them (milestone 11 Phase 1c).
 */
export interface Playhead {
  /** 0–1 of the song. */
  readonly position: number
  /** Song tick. */
  readonly tick: number
}
