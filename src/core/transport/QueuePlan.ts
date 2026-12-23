import type { ScheduledNote } from './ScheduledNote'

/** What to hand the output for a stretch of clock time (planQueue). */
export interface QueuePlan {
  readonly notes: readonly ScheduledNote[]
  readonly clicks: readonly { readonly time: number; readonly accent: boolean }[]
  /** Notes in the stretch that were already too late to play: they never sound. */
  readonly dropped: number
}
