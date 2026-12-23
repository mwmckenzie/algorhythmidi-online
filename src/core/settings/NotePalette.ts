/**
 * The built-in note colour sets (milestone 9.1, section C round 2): the pitch-class palette
 * (default), "7 Color Default" (the Default look's, fix(m9)), four other palettes by pitch class, one colour for every note, or one colour for
 * white-key notes and one for black-key notes (the last two take their colours from the look).
 */
export type NotePalette =
  'default' | 'sevenColour' | 'warm' | 'cool' | 'neon' | 'pastel' | 'mono' | 'twoTone'
