import type { GeneratorStats } from '@/core/generate/GeneratedSong'

const FINISHED: Readonly<Record<GeneratorStats['finished'], string>> = {
  length: 'Reached its length.',
  minutes: 'Stopped at the longest time.',
  bars: 'Stopped at the most bars.',
  effort: 'Ran out of search effort: raise it for a longer song.',
}

/** How a song came out, in a few plain lines. */
export function describeStats(stats: GeneratorStats): string[] {
  const n = (value: number) => value.toLocaleString()
  const choice = Math.round(stats.choice * 100)
  return [
    `${n(stats.bars)} bars · ${n(stats.notes)} notes`,
    `A choice at ${choice}% of steps${choice < 15 ? ': mostly a copy. Try less memory.' : ''}`,
    `${n(stats.backtracks)} steps undone · ${n(stats.jumps)} jumps`,
    FINISHED[stats.finished],
  ]
}
