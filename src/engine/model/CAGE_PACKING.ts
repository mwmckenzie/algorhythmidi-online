/**
 * The cage layer's per-instance attributes in its interleaved instance buffer (milestone 15:
 * packed in the cages worker as the layer draws them). Offsets are within one instance.
 */
export const CAGE_PACKING = {
  stride: 23,
  attributes: [
    { name: 'aRect', size: 4, offset: 0 },
    { name: 'aRectEnd', size: 2, offset: 4 },
    { name: 'aInner', size: 4, offset: 6 },
    { name: 'aEdges', size: 4, offset: 10 },
    { name: 'aInset', size: 4, offset: 14 },
    { name: 'aSpan', size: 2, offset: 18 },
    { name: 'aKind', size: 3, offset: 20 },
  ],
  /** Where the ticks a playlist's placement moves are: aRect's z, w and aSpan; aKind's deck. */
  startTick: 2,
  endTick: 3,
  spanStart: 18,
  spanEnd: 19,
  deck: 21,
  /** Values per instance in PackedCages.ticks: start, end, span start, span end. */
  tickStride: 4,
} as const
