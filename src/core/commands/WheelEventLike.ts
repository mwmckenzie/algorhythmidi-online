/** The parts of a WheelEvent that shortcuts read (core can't use the DOM type). */
export interface WheelEventLike {
  readonly shiftKey?: boolean
  readonly deltaX: number
  readonly deltaY: number
  /** 0 pixels, 1 lines, 2 pages. */
  readonly deltaMode: number
  /** 120 per notch, up and left positive; not in every browser. */
  readonly wheelDeltaX?: number
  readonly wheelDeltaY?: number
}
