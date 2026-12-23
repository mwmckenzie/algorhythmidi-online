import type { GeneratorStats } from '@/core/generate/GeneratedSong'
import type { GeneratorSettings } from '@/core/generate/GeneratorSettings'

export type Level = 'low' | 'middle' | 'high'

export interface Reading {
  readonly id: 'match' | 'freedom'
  readonly label: string
  readonly percent: number
  readonly level: Level
  /** The level in a word. */
  readonly tag: string
  readonly meaning: string
}

export interface SongDescription {
  readonly headline: string
  readonly facts: string
  /** None for a song stored before they were measured. */
  readonly readings: readonly Reading[]
  readonly tip: string | null
  readonly details: string
}

/*
 * Where the levels change, in percent. Set from the bundled songs in all four styles: the typical
 * match is 100 for Faithful, 90 for Classic, 60 for Remix and 12 for Wild, the typical freedom
 * 7, 28, 36 and 66.
 */
const MATCH_LEVELS = [35, 75] as const
const FREEDOM_LEVELS = [20, 50] as const

const MATCH_TAGS: Readonly<Record<Level, string>> = {
  low: 'Fresh',
  middle: 'Blended',
  high: 'Close',
}
const FREEDOM_TAGS: Readonly<Record<Level, string>> = {
  low: 'Tight',
  middle: 'Some room',
  high: 'Open',
}
const HEADLINES: Readonly<Record<Level, string>> = {
  low: 'New music from familiar notes',
  middle: 'Familiar passages, new turns',
  high: 'Stays close to the original',
}
const FINISHED: Readonly<Record<GeneratorStats['finished'], string>> = {
  length: 'reached its length',
  minutes: 'stopped at the longest time',
  bars: 'stopped at the most bars',
  effort: 'ran out of search effort',
}

/** How a song came out, in plain words. */
export function describeSong(stats: GeneratorStats, settings: GeneratorSettings): SongDescription {
  const n = (value: number) => value.toLocaleString()
  const { match, freedom } = stats
  const readings: Reading[] = []
  if (match !== undefined && freedom !== undefined) {
    readings.push(
      {
        id: 'match',
        label: 'Match to original',
        ...levelOf(match, MATCH_LEVELS, MATCH_TAGS),
        meaning: 'How much of the lead part is passages straight from the original.',
      },
      {
        id: 'freedom',
        label: 'Freedom',
        ...levelOf(freedom, FREEDOM_LEVELS, FREEDOM_TAGS),
        meaning: 'How open each next step was. 100% is a coin flip or better every time.',
      },
    )
  }
  return {
    headline: readings[0] === undefined ? 'Ready to play' : HEADLINES[readings[0].level],
    facts: `${n(stats.bars)} bars · ${n(stats.notes)} notes`,
    readings,
    tip: tipFor(stats, settings, readings),
    details: `It ${FINISHED[stats.finished]}, after ${n(stats.backtracks)} steps undone and ${n(stats.jumps)} jumps.`,
  }
}

function levelOf(
  share: number,
  [middle, high]: readonly [number, number],
  tags: Readonly<Record<Level, string>>,
): Pick<Reading, 'percent' | 'level' | 'tag'> {
  // From the rounded number, so the tag never disagrees with the percentage beside it.
  const percent = Math.round(share * 100)
  const level = percent >= high ? 'high' : percent >= middle ? 'middle' : 'low'
  return { percent, level, tag: tags[level] }
}

/**
 * What to change for a song unlike this one. Memory is what moves the match most; another seed
 * hardly does, so that is never the advice.
 */
function tipFor(
  stats: GeneratorStats,
  settings: GeneratorSettings,
  [match, freedom]: readonly Reading[],
): string | null {
  if (stats.finished === 'effort') return 'Want a longer song? Turn Search effort up.'
  if (match?.level === 'high' && settings.order > 1) {
    return 'Want something fresher? Turn Memory (under Chain) down to 1.'
  }
  // Tight as well: the source has too little to follow, and more memory wouldn't help.
  if (match?.level === 'low' && freedom?.level !== 'low' && settings.order < 3) {
    return `Want more of the original? Turn Memory (under Chain) up to ${settings.order + 1}.`
  }
  return null
}
