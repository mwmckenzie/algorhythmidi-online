import type { DrawnFill } from '@/core/settings/DrawnFill'

import type { StripeStyle } from '../notes/StripeStyle'

/** How a cage looks (brief decision 115). Colours are hex; widths and radius world units. */
export interface CageStyle {
  /** The drawn fill: the look's, or its fallback at this quality level. */
  readonly fill: DrawnFill
  readonly fillColor: string
  readonly fillOpacity: number
  readonly border: boolean
  readonly borderColor: string
  readonly borderWidth: number
  /** Strength on the glow layer (0 = the border doesn't bloom). */
  readonly borderGlow: number
  readonly cornerRadius: number
  /** The cage's own stripes (Stripes fill). */
  readonly stripes: StripeStyle
}
