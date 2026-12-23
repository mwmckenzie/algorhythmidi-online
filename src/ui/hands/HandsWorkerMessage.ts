import type { CagePlanInput } from '@/core/cages/rolling/CagePlanInput'
import type { HandExportOptions } from '@/core/hands/applyHandAssignment'
import type { CachedHands } from '@/core/hands/CachedHands'
import type { DetectedHands } from '@/core/hands/DetectedHands'
import type { HandReview } from '@/core/hands/HandReview'
import type { HandSettings } from '@/core/hands/HandSettings'
import type { SongMeter } from '@/core/timing/SongMeter'
import type { RollingCageBuild } from '@/engine/model/RollingCageBuild'

export type HandsRequest =
  | { readonly kind: 'detect'; readonly bytes: Uint8Array; readonly algorithm: string }
  | {
      readonly kind: 'resolve'
      readonly bytes: Uint8Array
      readonly settings: HandSettings
    }
  | {
      readonly kind: 'review'
      readonly bytes: Uint8Array
      readonly settings: HandSettings
      readonly meter: SongMeter
    }
  | {
      readonly kind: 'export'
      readonly bytes: Uint8Array
      readonly settings: HandSettings
      readonly options: HandExportOptions
    }
  | {
      /**
       * A song's rolling cages built to draw (milestone 15): `key` names the song's plan (its
       * file, hands, override and planner settings), kept in the worker; `region` a loop's.
       */
      readonly kind: 'cageBuild'
      readonly key: string
      readonly input: CagePlanInput
      readonly region: { readonly startTick: number; readonly endTick: number } | null
    }

export type HandsResult = DetectedHands | CachedHands | HandReview | Uint8Array | RollingCageBuild

/** The worker's own time on a request, ms; with `measure`, the result's size (milestone 15). */
interface ReplyTimes {
  readonly workerMs?: number
  readonly bytes?: number
}

export type HandsReply =
  | ({ readonly id: number; readonly result: HandsResult } & ReplyTimes)
  | ({ readonly id: number; readonly error: string } & ReplyTimes)
