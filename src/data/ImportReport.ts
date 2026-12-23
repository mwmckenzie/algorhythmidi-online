import type { ColourSetMerge } from '@/core/color/ColourSetMerge'
import type { ImportPlan } from '@/core/library/ImportPlan'
import type { LookEdits } from '@/core/looks/LookEdits'
import type { LookPins } from '@/core/looks/LookPins'

import type { UploadResult } from './UploadResult'

export interface ImportReport extends Omit<ImportPlan, 'setMeta' | 'setOverrides'> {
  readonly uploads: readonly UploadResult[]
  /** Saved looks the backup added (milestone 9.1). */
  readonly looksAdded: number
  /** Note colour sets the backup adds; the settings store applies them (milestone 10.6). */
  readonly colourSets: ColourSetMerge
  /** Stages the backup added (milestone 11.6). */
  readonly stagesAdded: number
  /** The backup's changes to built-in looks; the settings store merges them (milestone 11.6). */
  readonly lookOverrides: LookEdits
  /** The backup's pins (fix(m9)); the settings store merges them. */
  readonly lookPins: LookPins
}
