import { BarMap } from '../../timing/BarMap'
import { TempoMap } from '../../timing/TempoMap'
import type { CagePlanInput } from './CagePlanInput'
import { planRollingCages } from './planRollingCages'
import type { RollingCages } from './RollingCages'

/** A song's (or a loop's) rolling cages from plain data (the hands worker's `cages` request). */
export function planSongCages(input: CagePlanInput): RollingCages {
  const tempoMap = new TempoMap(input.ppq, input.tempoEvents)
  const barMap = BarMap.fromSong(input, input.override)
  return planRollingCages(
    input.notes.map((n) => ({ ...n, track: 0, channel: 0, velocity: 0 })),
    (n) => n.hand,
    { tempoMap, barMap },
    input.settings,
    input.region ?? null,
  )
}
