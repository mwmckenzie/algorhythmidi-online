// @vitest-environment node
import { describe, expect, it } from 'vitest'

import { planPrecache } from './planPrecache'

const SCOPE = '/algorhythmidi-online/'

describe('planPrecache', () => {
  const entries = [
    { url: `${SCOPE}index.html`, hash: 'new-index' },
    { url: `${SCOPE}assets/three.js`, hash: 'three' },
    { url: `${SCOPE}songs/minuet.mid`, hash: 'minuet-2' },
  ]

  it('copies what an older precache has with the same hash, and fetches the rest', () => {
    const plan = planPrecache(entries, [
      {
        cache: 'algo-precache-a',
        files: {
          [`${SCOPE}index.html`]: 'old-index',
          [`${SCOPE}assets/three.js`]: 'three',
          [`${SCOPE}songs/minuet.mid`]: 'minuet-1',
        },
      },
    ])
    expect(plan.copy).toEqual([{ url: `${SCOPE}assets/three.js`, from: 'algo-precache-a' }])
    expect(plan.fetch.map((e) => e.url)).toEqual([`${SCOPE}index.html`, `${SCOPE}songs/minuet.mid`])
  })

  it('fetches everything on a first install', () => {
    expect(planPrecache(entries, []).fetch).toHaveLength(3)
  })
})
