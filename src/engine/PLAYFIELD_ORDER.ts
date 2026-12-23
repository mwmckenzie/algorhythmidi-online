/**
 * The playfield's layer order (brief decision 132), as the main scene's `renderOrder`: lower
 * draws first. Every new layer is placed here, so the whole order reads in one place. The loop
 * tint is applied by each layer's shader, the glow and screen effects are passes of their own,
 * and note names have their own scene (they sort among themselves by `whiteNames`/`blackNames`).
 */
export const PLAYFIELD_ORDER = {
  /** 1. The highway's background, then the black-key lane shading. */
  surface: 0,
  blackLanes: 0.5,
  /** Stencil only (not a layer): keeps a cage's fill off the notes over it. */
  noteMasks: 0.5,
  /** 3. Lane lines, then the B/C and E/F boundaries. */
  laneLines: 0.6,
  boundaryLines: 0.62,
  /** 4. Bar and beat lines. */
  grid: 0.7,
  /** 5. Loop start/end lines and the playlist seam (its band just under them). */
  loopLines: 0.8,
  /** 6–8. The pedal cage, the left hand cage, the right hand cage over it. */
  pedalCages: 1,
  leftHandCage: 1.1,
  rightHandCage: 1.15,
  /** 9. Every sustain tail under every head. */
  whiteSustains: 3,
  blackSustains: 3.02,
  blackRidges: 3.04,
  /** 10. Heads: white, the black notes' outline, then black. */
  whiteHeads: 3.1,
  outline: 3.5,
  blackHeads: 3.7,
  /** 11. Lite's fake glow (milestone 11 Phase 3): soft halos around glowing heads. */
  fakeGlow: 3.8,
  /** 12. The hit line. */
  hitLine: 4,
  /** Outside the order: the debug look-ahead guides (`?guides=1`). */
  guides: 5,
  /** 13. The keyboard: keys, light cones, then the key labels, which move with a pressed key. */
  keys: 6,
  lightCones: 6.4,
  /** Lite's fake glow around pressed keys (milestone 11 Phase 3). */
  keyGlow: 6.45,
  keyLabels: 6.5,
  /** 14. Particles and effects: smoke under the sparks and the held glow. */
  smoke: 6.9,
  particles: 7,
  heldGlow: 7,
  /**
   * 15. The overlay pass, a scene of its own: the lit borders of keys pressed on the MIDI keyboard
   * (milestone 17) after the keys' depth alone, then the note names.
   */
  inputKeyDepth: 2,
  inputBorders: 2.1,
  whiteNames: 3.15,
  blackNames: 3.75,
} as const
