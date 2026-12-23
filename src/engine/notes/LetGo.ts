import type { NoteInstance } from '../model/NoteInstance'

/**
 * Where a note's hand lets go of it and the pedal holds the rest (milestone 11.5): its tick, or
 * undefined when the hand holds it to its end. A lookup, so a song (by note id) and a playlist
 * timeline (by id and end, a song may come back) can each say it their way.
 */
export type LetGo = (note: NoteInstance) => number | undefined
