import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { LoadedSong } from './LoadedSong'
import { RollingCagePlanner } from './RollingCagePlanner'

const buildCages = vi.fn<(key: string, input: unknown, region: unknown) => Promise<unknown>>(
  (key, _input, region) => Promise.resolve({ key, region }),
)

vi.mock('../hands/HandsWorkerClient', () => ({
  HandsWorkerClient: class {
    buildCages = buildCages
  },
}))
vi.mock('./cagePlanInput', () => ({
  cagePlanInput: () => ({}),
}))

const SETTINGS = { comfortSpan: 7, maxStretch: 12, balance: 0.5, minWidth: 5 }
const bars5to8 = { startTick: 5760, endTick: 11520 }

/** A loaded song: the same file and hands make the same song, whichever object. */
function loadedSong(hands: readonly ('right' | 'left')[] = ['right', 'left'], id = 'abc') {
  const notes = hands.map((_, i) => ({ id: `n${i}` }))
  return {
    song: { id, notes },
    notes: hands.map((hand, i) => ({ id: `n${i}`, hand })),
    override: null,
  } as unknown as LoadedSong
}

describe('RollingCagePlanner', () => {
  beforeEach(() => buildCages.mockClear())

  it('keeps a loop’s build by its range: the same loop again is built once (review round 8)', async () => {
    const planner = new RollingCagePlanner()
    const song = loadedSong()
    const first = planner.build(song, SETTINGS, bars5to8)
    planner.build(song, SETTINGS, null)
    planner.build(song, SETTINGS, { startTick: 0, endTick: 5760 })
    expect(planner.build(song, SETTINGS, { ...bars5to8 })).toBe(first)
    expect(buildCages).toHaveBeenCalledTimes(3)
    await first
  })

  it('builds again for other settings', () => {
    const planner = new RollingCagePlanner()
    const song = loadedSong()
    planner.build(song, SETTINGS, bars5to8)
    planner.build(song, { ...SETTINGS, maxStretch: 14 }, bars5to8)
    expect(buildCages).toHaveBeenCalledTimes(2)
  })

  it('keeps builds by the song’s file and hands, not the loaded song: loaded again, no new plan (milestone 15)', () => {
    const planner = new RollingCagePlanner()
    const first = planner.build(loadedSong(), SETTINGS)
    expect(planner.build(loadedSong(), SETTINGS)).toBe(first)
    expect(buildCages).toHaveBeenCalledTimes(1)
  })

  it('plans again for other hands or another file', () => {
    const planner = new RollingCagePlanner()
    planner.build(loadedSong(['right', 'left']), SETTINGS)
    planner.build(loadedSong(['left', 'left']), SETTINGS)
    planner.build(loadedSong(['right', 'left'], 'other'), SETTINGS)
    expect(buildCages).toHaveBeenCalledTimes(3)
  })

  it('names the song’s plan the same for a loop and the whole song, so the worker plans it once', () => {
    const planner = new RollingCagePlanner()
    planner.build(loadedSong(), SETTINGS)
    planner.build(loadedSong(), SETTINGS, bars5to8)
    const [whole, loop] = buildCages.mock.calls
    expect(loop?.[0]).toBe(whole?.[0])
    expect(loop?.[2]).toEqual(bars5to8)
  })

  it('keeps a few builds, the oldest dropped first', () => {
    const planner = new RollingCagePlanner()
    const first = planner.build(loadedSong(), SETTINGS)
    for (let i = 0; i < 8; i++) planner.build(loadedSong(['left'], `song${i}`), SETTINGS)
    expect(planner.build(loadedSong(), SETTINGS)).not.toBe(first)
  })

  it('tries again after a build failed', async () => {
    const planner = new RollingCagePlanner()
    buildCages.mockImplementationOnce(() => Promise.reject(new Error('no')))
    await expect(planner.build(loadedSong(), SETTINGS)).rejects.toThrow('no')
    await planner.build(loadedSong(), SETTINGS)
    expect(buildCages).toHaveBeenCalledTimes(2)
  })
})
