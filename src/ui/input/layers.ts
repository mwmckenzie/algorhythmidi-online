const LAYER = '[data-dismissable-layer]'

/** Open Reka layers (tooltips, dialogs and pages, popovers, menus, select lists), oldest first. */
function openLayers(): Element[] {
  return [...document.querySelectorAll(LAYER)].filter(
    (el) => el.getAttribute('data-state') !== 'closed',
  )
}

/**
 * The Esc rule (milestone 11 Phase 1d): Esc closes only the topmost layer, one per press. Reka
 * gives Esc to its newest open layer (a tooltip over a dialog, a dialog over a page); the app's
 * own Esc handlers (a docked panel, the player's) act only when no Reka layer is open, and a
 * dialog's other close keys only when it is the topmost.
 */
export const layers = {
  /** Whether any Reka layer is open: then Esc is Reka's. */
  anyOpen(): boolean {
    return openLayers().length > 0
  },
  /** Whether a menu, popover or dialog is open (a tooltip isn't one): a press outside closes it. */
  popupOpen(): boolean {
    return openLayers().some((el) => el.querySelector('[role="tooltip"]') === null)
  },
  /** Whether `element` is (inside) the topmost open layer. */
  isTop(element: Element | null): boolean {
    const top = openLayers().at(-1)
    return element !== null && top !== undefined && (top === element || top.contains(element))
  },
}
