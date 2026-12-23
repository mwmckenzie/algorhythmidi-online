/**
 * A glide step (milestone 11.5, review rounds 2 and 3): each edge moves at most `semitones` and
 * the onsets are less than `beats` apart (Canon's bass in eighths, exactly half a beat, isn't one), as in fast runs, scales and arpeggios. A chain of them
 * is one continuous shape that follows the notes, not moves with ribbons. Slower lines (a
 * ground bass) hold a steady position with reaches, or make a clear move.
 */
export const GLIDE = { semitones: 3, beats: 0.5 } as const
