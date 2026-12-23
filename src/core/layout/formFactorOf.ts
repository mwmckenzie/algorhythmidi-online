import type { FormFactor } from './FormFactor'

/** Below this height a landscape viewport is a phone's (Matt's phone: about 792 × 360). */
export const PHONE_LANDSCAPE_MAX_HEIGHT = 500
/** Below this width a portrait viewport is a phone's (Matt's phone: about 360 × 780). */
export const PHONE_PORTRAIT_MAX_WIDTH = 600
/**
 * A phone held sideways: the top band, from the screen's top to the transport row's bottom (CSS
 * px), is outside the protected zone at any look-ahead (brief decision 139, its third exception).
 * The HUD's text and transport sit there, over the highway's far end.
 */
export const PHONE_LANDSCAPE_TOP_BAND = 76
/** Below this width a portrait viewport is a tablet's; its pages go to one column (rule 9). */
export const TABLET_PORTRAIT_MAX_WIDTH = 900

/**
 * The form factor of a viewport in CSS px (milestone 13, decisions 1 and 10). By size, not by
 * device: a desktop window made phone-sized gets the phone's layout, as it would need it.
 */
export function formFactorOf(width: number, height: number): FormFactor {
  if (width > height) return height < PHONE_LANDSCAPE_MAX_HEIGHT ? 'phone-landscape' : 'desktop'
  if (width < PHONE_PORTRAIT_MAX_WIDTH) return 'phone-portrait'
  if (width < TABLET_PORTRAIT_MAX_WIDTH) return 'tablet-portrait'
  return 'desktop'
}

/** The smallest touch target, in CSS px, for a form factor (rule 5; 48 on a tablet upright). */
export function targetMin(form: FormFactor): number {
  switch (form) {
    case 'phone-landscape':
    case 'phone-portrait':
      return 44
    case 'tablet-portrait':
      return 48
    case 'desktop':
      return 0
  }
}

/**
 * The pages' one-column layouts (rule 7; round 6: tablets upright too, "below 900 px wide"):
 * a list, then the chosen item with back, the actions pinned at the bottom.
 */
export function oneColumn(form: FormFactor): boolean {
  return form !== 'desktop'
}

/** Panels open over the player, not beside it (decision 4): phones and tablets upright. */
export function panelsOver(form: FormFactor): boolean {
  return form !== 'desktop'
}
