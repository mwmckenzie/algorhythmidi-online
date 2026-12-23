/** A point in CSS pixels, from the viewport's top left. */
export interface ScreenPoint {
  readonly x: number
  readonly y: number
}

/**
 * The protected zone on screen (design rule 1, brief decision 131), in CSS pixels from the
 * viewport's top left: the highway from the hit line up to two bars ahead, as the trapezoid the
 * keyboard's width makes in perspective (near left, near right, far right, far left), and the
 * keyboard's box.
 */
export interface ProtectedZone {
  readonly highway: readonly [ScreenPoint, ScreenPoint, ScreenPoint, ScreenPoint]
  readonly keyboard: {
    readonly left: number
    readonly top: number
    readonly right: number
    readonly bottom: number
  }
}
