/**
 * The rules of a rolling cage's drawn outline (milestone 11.5, review rounds 4 and 5). They
 * serve the fourth priority, calm (see cageOutlines), and give way to the three above it.
 */
export const OUTLINE_RULES = {
  /** Beats an edge may come in for before going out again and still be held out. */
  holdBeats: 2,
  /** The smallest change of an edge drawn, in semitones: a smaller one holds the wider value. */
  minStep: 3,
  /** A plateau's slope either side of a beat line, in beats (less in short beats). */
  slopeBeats: 1 / 8,
  /**
   * The least free time a move needs to be drawn as a ribbon, in beats: with less, the two
   * outlines meet directly with one border between them.
   */
  minRibbonBeats: 1 / 8,
  /**
   * The least time the carve keeps its split point between the hands, in beats (review round
   * 7): a shorter change of the meeting edge (a tooth) holds the neighbouring split instead.
   */
  splitHoldBeats: 1 / 4,
} as const
