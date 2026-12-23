import type { RouteLocationRaw, Router } from 'vue-router'

/**
 * A page's × and Esc: back to where you came from. Opened straight from a link (no earlier page
 * in the app), it goes to `fallback`, the studio by default.
 */
export function goBack(router: Router, fallback: RouteLocationRaw = { name: 'player' }): void {
  if (typeof router.options.history.state.back === 'string') router.back()
  else void router.push(fallback)
}
