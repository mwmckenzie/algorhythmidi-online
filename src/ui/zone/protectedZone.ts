import { boxMeetsZone } from '@/core/zone/boxMeetsZone'
import type { ProtectedZone } from '@/core/zone/ProtectedZone'

let source: (() => ProtectedZone | null) | null = null

/**
 * The protected zone while practising (design rule 1, brief decision 131). The player sets the
 * source while its playfield is showing (not under a full page, Home or the loop editor, and not
 * while listening, the rule's exception); hints and tooltips ask it before they show.
 */
export const protectedZone = {
  setSource(next: (() => ProtectedZone | null) | null): void {
    source = next
  },
  /** The zone now, or null when nothing is protected. */
  current(): ProtectedZone | null {
    return source?.() ?? null
  },
  /** Whether an element's box crosses the zone now. */
  covers(element: Element): boolean {
    const zone = source?.() ?? null
    return zone !== null && boxMeetsZone(element.getBoundingClientRect(), zone)
  },
}
