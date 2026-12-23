// @vitest-environment node
import { describe, expect, it } from 'vitest'

import { routeRequest } from './routeRequest'

const SCOPE = '/algorhythmidi-online/'

describe('routeRequest', () => {
  const precached = new Set([
    `${SCOPE}index.html`,
    `${SCOPE}assets/index-abc.js`,
    `${SCOPE}songs/manifest.json`,
  ])
  const route = (path: string, navigate = false) =>
    routeRequest({ path, navigate, scope: SCOPE, precached })

  it('serves every navigation in the scope the precached shell: deep links are hashes', () => {
    expect(route(SCOPE, true)).toBe('shell')
    expect(route(`${SCOPE}index.html`, true)).toBe('shell')
    expect(route(`${SCOPE}other.html`, true)).toBe('network')
  })

  it('precached files, samples, and the rest', () => {
    expect(route(`${SCOPE}assets/index-abc.js`)).toBe('precache')
    expect(route(`${SCOPE}songs/manifest.json`)).toBe('precache')
    expect(route(`${SCOPE}samples/splendid-grand-piano/FF_A0.ogg`)).toBe('sample')
    expect(route(`${SCOPE}assets/index-old.js`)).toBe('network')
    expect(route('/elsewhere/sw.js')).toBe('network')
  })
})
