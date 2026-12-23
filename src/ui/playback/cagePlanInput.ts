import type { CagePlanInput } from '@/core/cages/rolling/CagePlanInput'
import type { RollingSettings } from '@/core/cages/rolling/RollingSettings'
import type { Hand } from '@/core/hands/Hand'

import type { LoadedSong } from './LoadedSong'

/**
 * A loaded song as the rolling planner's input (milestone 11.5): each shown note's hand, with
 * its written length (the planner decides what the pedal holds, not the sustained notes).
 */
export function cagePlanInput(
  loaded: LoadedSong,
  settings: RollingSettings,
  region: { readonly startTick: number; readonly endTick: number } | null = null,
): CagePlanInput {
  const hands = new Map<string, Hand>()
  for (const n of loaded.notes) hands.set(n.id, n.hand)
  const notes: { id: string; midi: number; startTick: number; endTick: number; hand: Hand }[] = []
  for (const n of loaded.song.notes) {
    const hand = hands.get(n.id)
    if (hand === undefined) continue
    notes.push({ id: n.id, midi: n.midi, startTick: n.startTick, endTick: n.endTick, hand })
  }
  const { song } = loaded
  return {
    notes,
    ppq: song.ppq,
    tempoEvents: song.tempoEvents,
    timeSignatureEvents: song.timeSignatureEvents,
    durationTicks: song.durationTicks,
    ...(song.barOneStartTick === undefined ? {} : { barOneStartTick: song.barOneStartTick }),
    override: loaded.override ?? null,
    settings: {
      comfortSpan: settings.comfortSpan,
      maxStretch: settings.maxStretch,
      balance: settings.balance,
      minWidth: settings.minWidth,
    },
    region,
  }
}
