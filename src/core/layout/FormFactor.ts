/**
 * The layout a viewport gets (milestone 13): a phone held sideways is for practising, held
 * upright for browsing; a tablet upright keeps the desktop player with larger targets; anything
 * else is laid out as on the desktop.
 */
export type FormFactor = 'phone-landscape' | 'phone-portrait' | 'tablet-portrait' | 'desktop'
