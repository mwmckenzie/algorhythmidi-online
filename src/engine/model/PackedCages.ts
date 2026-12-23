/**
 * A cage layer's instances, packed as the layer draws them (milestone 15): one interleaved array
 * in CAGE_PACKING's layout, in time order. Rolling cages are built and packed in the cages
 * worker and transferred, so the main thread only wraps the arrays in a geometry.
 */
export interface PackedCages {
  readonly count: number
  /** `count × CAGE_PACKING.stride` values: the instance buffer itself. */
  readonly data: Float32Array
  /**
   * Each instance's start and end tick and its outline's span (start, end), unrounded: culling
   * and a playlist's placement read these, not the buffer's 32-bit copies.
   */
  readonly ticks: Float64Array
}
