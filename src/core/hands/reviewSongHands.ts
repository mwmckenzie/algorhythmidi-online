import { DEFAULT_ROLLING_SETTINGS } from '../cages/rolling/DEFAULT_ROLLING_SETTINGS'
import { planRollingCages } from '../cages/rolling/planRollingCages'
import { readMidiFile } from '../midi/readMidiFile'
import { parseMidi } from '../song/parseMidi'
import { BarMap } from '../timing/BarMap'
import type { SongMeter } from '../timing/SongMeter'
import { TempoMap } from '../timing/TempoMap'
import { assignmentHandOf } from './assignmentHandOf'
import { extractNotes } from './extractNotes'
import { fileSplitContext } from './fileSplitContext'
import type { HandReview } from './HandReview'
import type { HandSettings } from './HandSettings'
import { resolveHands } from './resolveHands'

/**
 * A file's hands for the Review page, without flips. The notes it isn't sure about are the
 * method's, plus those the rolling cages find likely in the wrong hand (milestone 11.5 review
 * round 2: beyond the stretch for their hand, comfortable for the other), so each is one click
 * from a flip. Detection itself isn't changed.
 */
export function reviewSongHands(
  bytes: Uint8Array,
  settings: HandSettings,
  meter: SongMeter = { override: null, barOneStartTick: null },
): HandReview {
  const file = readMidiFile(bytes)
  const { hands, uncertain } = resolveHands(
    extractNotes(file),
    { ...settings, flips: {} },
    fileSplitContext(file),
  )
  const parsed = parseMidi(bytes, { fileName: '' })
  // The cages group notes by bar, so they use the bars the player shows.
  const song =
    meter.barOneStartTick === null ? parsed : { ...parsed, barOneStartTick: meter.barOneStartTick }
  const handOf = assignmentHandOf(song.noteIds, hands)
  const caged =
    handOf === null
      ? []
      : planRollingCages(
          song.notes,
          handOf,
          {
            tempoMap: new TempoMap(song.ppq, song.tempoEvents),
            barMap: BarMap.fromSong(song, meter.override),
          },
          DEFAULT_ROLLING_SETTINGS,
        ).likelyWrongHand
  return { computed: hands, uncertain: [...new Set([...uncertain, ...caged])] }
}
