// @vitest-environment node
import type { SmplrPreset } from 'smplr'
import { describe, expect, it, vi } from 'vitest'

import { firstPassPreset, presetSamples } from './firstPassPreset'
import type { SampleProgress } from './SampleProgress'
import { selfHostedPianoPreset } from './selfHostedPianoPreset'
import { TwoPassPiano } from './TwoPassPiano'

const full = selfHostedPianoPreset('')
const first = firstPassPreset(full)
const FIRST = new Set(presetSamples(first))
const ALL = presetSamples(full)

/** A fake instrument: records each preset it's pointed at, and never starts a note. */
class FakePiano {
  readonly presets: SmplrPreset[] = []
  readonly buffers: number[] = []
  constructor(preset: SmplrPreset, buffers: ReadonlyMap<string, string>) {
    this.presets.push(preset)
    this.buffers.push(buffers.size)
  }
  repoint(preset: SmplrPreset, buffers: ReadonlyMap<string, string>): Promise<void> {
    this.presets.push(preset)
    this.buffers.push(buffers.size)
    return Promise.resolve()
  }
}

const settle = () => new Promise<void>((r) => setTimeout(r, 0))

/** The passes over loads that finish when the test says (or at once, `instant`). */
function setUp(options: { instant?: boolean; fails?: string; after?: Promise<void> } = {}) {
  const started: string[] = []
  const live = { count: 0, most: 0 }
  const pending: (() => void)[] = []
  const error = vi.spyOn(console, 'error').mockImplementation(() => {})
  const load = (sample: string) => {
    started.push(sample)
    live.count++
    live.most = Math.max(live.most, live.count)
    return new Promise<string>((resolve, reject) => {
      const done = () => {
        live.count--
        if (sample === options.fails) reject(new Error('404'))
        else resolve(`buffer ${sample}`)
      }
      if (options.instant === true) queueMicrotask(done)
      else pending.push(done)
    })
  }
  const pianos: FakePiano[] = []
  const progress: SampleProgress[] = []
  const passes = new TwoPassPiano<string>({
    full,
    first,
    load,
    limit: () => 3,
    instruments: (preset, buffers) => {
      for (let i = 0; i < 48; i++) pianos.push(new FakePiano(preset, buffers))
      return Promise.resolve(pianos)
    },
    secondPassAfter: options.after,
    onProgress: (p) => progress.push(p),
  })
  /** Finishes every load started so far, then lets the next ones start. */
  const finishAll = async () => {
    while (pending.length > 0) {
      for (const done of pending.splice(0)) done()
      await settle()
    }
  }
  const finishFirst = async () => {
    for (const done of pending.splice(0)) done()
    await settle()
  }
  return { passes, started, live, pianos, progress, finishAll, finishFirst, error }
}

describe('TwoPassPiano (milestone 14)', () => {
  it('the first pass all at once, then the rest at most 3 at once; firstPass before any of the rest', async () => {
    const t = setUp()
    expect(t.started).toHaveLength(FIRST.size)
    expect(t.started.every((s) => FIRST.has(s))).toBe(true)
    let firstIn = false
    void t.passes.firstPass.then(() => (firstIn = true))
    for (let i = 0; i < 4; i++) await settle()
    expect(firstIn).toBe(false)
    // The first pass in: every instrument made from its 29 buffers, then the second pass starts.
    t.live.most = 0
    for (let round = 0; round < 3; round++) {
      await t.finishAll()
    }
    await t.passes.full
    expect(firstIn).toBe(true)
    expect(t.live.most).toBeLessThanOrEqual(3)
    expect(t.started.slice(FIRST.size).every((s) => !FIRST.has(s))).toBe(true)
    // Nothing decoded twice.
    expect(new Set(t.started).size).toBe(t.started.length)
    expect(t.started).toHaveLength(ALL.length)
    t.error.mockRestore()
  })

  it('the swap: once, after the last buffer, every one of the 48 re-pointed in place at the full piano', async () => {
    const t = setUp({ instant: true })
    await t.passes.firstPass
    expect(t.pianos).toHaveLength(48)
    expect(t.passes.stage).toBe('basic')
    expect(await t.passes.full).toBe(true)
    expect(t.passes.stage).toBe('full')
    for (const p of t.pianos) {
      expect(p.presets).toEqual([first, full])
      expect(p.buffers).toEqual([FIRST.size, ALL.length])
    }
    // The status line: loading → basic (counting the rest) → full.
    expect(t.progress[0]).toEqual({ stage: 'loading', loaded: 0, total: FIRST.size })
    expect(t.progress.some((p) => p.stage === 'basic' && p.total === ALL.length - FIRST.size)).toBe(
      true,
    )
    expect(t.progress[t.progress.length - 1]?.stage).toBe('full')
    t.error.mockRestore()
  })

  it('a second-pass file failing twice: the first pass stays, no swap', async () => {
    const t = setUp({ instant: true, fails: 'FF C4' })
    await t.passes.firstPass
    expect(await t.passes.full).toBe(false)
    expect(t.passes.stage).toBe('basic')
    expect(t.pianos.every((p) => p.presets.length === 1)).toBe(true)
    expect(t.started.filter((s) => s === 'FF C4')).toHaveLength(2)
    t.error.mockRestore()
  })

  it('a first-pass file failing twice: its neighbours cover its keys', async () => {
    const gone = [...FIRST][5] as string
    const t = setUp({ instant: true, fails: gone })
    await t.passes.firstPass
    const used = t.pianos[0]?.presets[0] as SmplrPreset
    expect(presetSamples(used)).toHaveLength(FIRST.size - 1)
    // It's tried again with the rest, and fails again: the first pass stays.
    expect(await t.passes.full).toBe(false)
    t.error.mockRestore()
  })

  it('the second pass waits for its start (a song open)', async () => {
    let start = () => {}
    const t = setUp({ instant: true, after: new Promise<void>((r) => (start = r)) })
    await t.passes.firstPass
    for (let i = 0; i < 5; i++) await settle()
    expect(t.started).toHaveLength(FIRST.size)
    expect(t.progress[t.progress.length - 1]).toEqual({
      stage: 'basic',
      loaded: 0,
      total: ALL.length - FIRST.size,
    })
    start()
    expect(await t.passes.full).toBe(true)
    t.error.mockRestore()
  })

  it('stopped during the second pass: no swap', async () => {
    const t = setUp()
    // The first pass only: its loads finish, and the second pass's first three start.
    await t.finishFirst()
    await t.passes.firstPass
    expect(t.started.length).toBeGreaterThan(FIRST.size)
    t.passes.stop()
    await t.finishAll()
    expect(await t.passes.full).toBe(false)
    expect(t.pianos.every((p) => p.presets.length === 1)).toBe(true)
    t.error.mockRestore()
  })

  it("the bench's reload: back to the first pass in place, then the second pass again", async () => {
    const t = setUp({ instant: true })
    await t.passes.full
    const before = t.started.length
    const again = t.passes.reloadSecondPass()
    expect(t.passes.stage).toBe('basic')
    expect(await again).toBe(true)
    expect(t.started.length - before).toBe(ALL.length - FIRST.size)
    for (const p of t.pianos) expect(p.presets).toEqual([first, full, first, full])
    t.error.mockRestore()
  })

  it("the song's range orders the second pass", async () => {
    const t = setUp()
    t.passes.setRange(96, 108)
    await t.finishAll()
    await t.passes.full
    const second = t.started.slice(FIRST.size)
    // The first three loaded are high notes (C6 and up, in smplr's names C5 and up).
    for (const s of second.slice(0, 3))
      expect(Number(/(-?\d)$/.exec(s)?.[1])).toBeGreaterThanOrEqual(6)
    t.error.mockRestore()
  })
})
