/** One hand's cages measured for the review sheet and corpus stats (milestone 11.5). */
export interface HandCageStats {
  /** Semitones, weighted by how long each cage lasts. */
  readonly averageWidth: number
  /** Share of the time (0–1) wider than the comfortable span. */
  readonly aboveComfort: number
  readonly movesPerBar: number
  /** Glide pieces (sloped, review round 2) per bar: a run's continuous shape, not moves. */
  readonly glidesPerBar: number
  /** The longest continuous time (beats) wider than 10 semitones, touching cages joined. */
  readonly longestStretchBeats: number
  /** Share of moves (0–1) made in free time (with length); null for By bar. */
  readonly freeMoves: number | null
}
