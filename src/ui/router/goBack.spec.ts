import { describe, expect, it, vi } from 'vitest'
import type { Router } from 'vue-router'

import { goBack } from './goBack'

function fakeRouter(back: string | null) {
  const router = {
    options: { history: { state: { back } } },
    back: vi.fn<() => void>(),
    push: vi.fn<(to: unknown) => Promise<void>>(() => Promise.resolve()),
  }
  return router
}

describe('goBack', () => {
  it('goes back when an earlier page of the app is in history', () => {
    const router = fakeRouter('/welcome')
    goBack(router as unknown as Router)
    expect(router.back).toHaveBeenCalledOnce()
    expect(router.push).not.toHaveBeenCalled()
  })

  it('goes to the player, or the given page, when opened straight from a link', () => {
    const router = fakeRouter(null)
    goBack(router as unknown as Router)
    expect(router.push).toHaveBeenLastCalledWith({ name: 'player' })
    goBack(router as unknown as Router, { name: 'library' })
    expect(router.push).toHaveBeenLastCalledWith({ name: 'library' })
    expect(router.back).not.toHaveBeenCalled()
  })
})
