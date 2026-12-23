import { describe, expect, it } from 'vitest'

import { mulberry32 } from '../bench/mulberry32'
import type { QualityLevel } from '../settings/QualityLevel'
import {
  type GovernorChange,
  type GovernorEvent,
  type GovernorState,
  initialGovernor,
  stepGovernor,
} from './governor'

const SIXTY = 1000 / 60
const budget = (level: QualityLevel) =>
  level === 'lite' || level === 'minimal' ? 1000 / 30 : SIXTY

/** Runs events through the governor; returns the last state and every change. */
function run(state: GovernorState, events: readonly GovernorEvent[]) {
  const changes: GovernorChange[] = []
  let s = state
  for (const event of events) {
    const next = stepGovernor(s, event, budget)
    s = next.state
    if (next.change !== null) changes.push(next.change)
  }
  return { state: s, changes }
}

/** `seconds` of playing frames, each `interval` ms (or from a function). */
const frames = (seconds: number, interval: number | ((i: number) => number)): GovernorEvent[] => {
  const out: GovernorEvent[] = []
  let t = 0
  for (let i = 0; t < seconds * 1000; i++) {
    const ms = typeof interval === 'number' ? interval : interval(i)
    out.push({ kind: 'frame', interval: ms, playing: true })
    t += ms
  }
  return out
}

describe('the governor', () => {
  it('steps down one level after 3 s over budget, only at the next safe point', () => {
    // Every other frame misses vsync at 60: p90 33 ms, over 1.25 × 16.7.
    const stutter = frames(10, (i) => (i % 2 === 0 ? SIXTY : 2 * SIXTY))
    const playing = run(initialGovernor('high'), stutter)
    expect(playing.changes).toEqual([])
    expect(playing.state.due).toBe(true)
    // Not mid-phrase: only the safe point steps.
    const atLoop = run(playing.state, [{ kind: 'loop' }])
    expect(atLoop.changes).toEqual([{ from: 'high', to: 'balanced', reason: 'stutter' }])
    expect(atLoop.state.level).toBe('balanced')
  })

  it('needs the whole 3 s over budget, and 3 s of frames to judge at all', () => {
    const short = run(initialGovernor('high'), [...frames(2, 2 * SIXTY), { kind: 'stop' }])
    expect(short.changes).toEqual([])
    // A stutter of 2 s inside smooth playing never builds up 3 s over budget.
    const burst = run(initialGovernor('high'), [
      ...frames(4, SIXTY),
      ...frames(1.5, 2 * SIXTY),
      ...frames(4, SIXTY),
      { kind: 'stop' },
    ])
    expect(burst.changes).toEqual([])
  })

  it('ignores a p90 just over the budget (timer jitter at 60 Hz)', () => {
    const jitter = run(initialGovernor('high'), [
      ...frames(20, (i) => SIXTY + (i % 3) * 0.6),
      {
        kind: 'stop',
      },
    ])
    expect(jitter.changes).toEqual([])
  })

  it('never counts paused frames', () => {
    const paused: GovernorEvent[] = Array.from({ length: 600 }, () => ({
      kind: 'frame',
      interval: 100,
      playing: false,
    }))
    expect(run(initialGovernor('high'), [...paused, { kind: 'stop' }]).changes).toEqual([])
  })

  it('never steps up after a play that stepped down', () => {
    const down = run(initialGovernor('high'), [...frames(6, 3 * SIXTY), { kind: 'pause' }])
    expect(down.state.level).toBe('balanced')
    const rest = run(down.state, [...frames(40, 8), { kind: 'stop' }])
    expect(rest.changes).toEqual([])
  })

  it('steps down at most once per play, and never below Minimal', () => {
    const stutter = frames(6, 3 * SIXTY)
    const once = run(initialGovernor('high'), [
      ...stutter,
      { kind: 'loop' },
      ...stutter,
      { kind: 'loop' },
      ...stutter,
      { kind: 'stop' },
    ])
    expect(once.changes.map((c) => c.to)).toEqual(['balanced'])
    // The next song may step again.
    const next = run(once.state, [{ kind: 'song' }, ...frames(6, 200), { kind: 'seam' }])
    expect(next.changes.map((c) => c.to)).toEqual(['lite'])
    const bottom = run(initialGovernor('minimal'), [...frames(6, 500), { kind: 'stop' }])
    expect(bottom.changes).toEqual([])
  })

  it('steps back up only between plays, after 30 s comfortable, never above the probed level', () => {
    const down = run(initialGovernor('balanced'), [...frames(6, 3 * SIXTY), { kind: 'stop' }])
    expect(down.state.level).toBe('lite')
    // Lite is capped at 30: comfortable means no frame over 1.25 × 33.3.
    // 3 s to fill the window, then 31 s comfortable.
    const smooth = frames(34, 1000 / 30)
    const atLoop = run(down.state, [
      { kind: 'song' },
      ...smooth,
      { kind: 'loop' },
      { kind: 'pause' },
    ])
    expect(atLoop.changes).toEqual([])
    const atStop = run(atLoop.state, [{ kind: 'stop' }])
    expect(atStop.changes).toEqual([{ from: 'lite', to: 'balanced', reason: 'smooth' }])
    // At the probed level it stays, however smooth.
    const top = run(atStop.state, [{ kind: 'song' }, ...frames(40, 5), { kind: 'stop' }])
    expect(top.changes).toEqual([])
  })

  it('not before 30 s comfortable', () => {
    const down = run(initialGovernor('high'), [...frames(6, 3 * SIXTY), { kind: 'stop' }])
    const early = run(down.state, [{ kind: 'song' }, ...frames(28, 8), { kind: 'stop' }])
    expect(early.changes).toEqual([])
  })

  it('doubles the wait after a step up that ends in a step down in the same song', () => {
    const down = run(initialGovernor('high'), [...frames(6, 3 * SIXTY), { kind: 'stop' }])
    const up = run(down.state, [{ kind: 'song' }, ...frames(34, 8), { kind: 'stop' }])
    expect(up.state.level).toBe('high')
    // Same song: High stutters again.
    const again = run(up.state, [...frames(6, 3 * SIXTY), { kind: 'pause' }])
    expect(again.changes.map((c) => c.reason)).toEqual(['stutter'])
    expect(again.state.upAfterMs).toBe(60_000)
    const notYet = run(again.state, [{ kind: 'song' }, ...frames(45, 8), { kind: 'stop' }])
    expect(notYet.changes).toEqual([])
  })

  it('never flaps on noisy series: at most one change per song', () => {
    const random = mulberry32(7)
    // 5 trials of 6 songs: 14 steps down and 4 up, and a governor that steps twice in a play
    // fails here. 20 trials took 5.6 s on a CI runner, over Vitest's 5 s (fix(m11)).
    for (let trial = 0; trial < 5; trial++) {
      let state = initialGovernor('high')
      for (let song = 0; song < 6; song++) {
        // Noisy frames around the budget, with stutters of varying length, pauses and loops.
        // Each song ends at its boundary, where a step up belongs to the song that earned it.
        const events: GovernorEvent[] = []
        for (let phrase = 0; phrase < 8; phrase++) {
          const base = SIXTY * (0.6 + random() * 1.2)
          events.push(...frames(1 + random() * 6, () => base * (0.8 + random() * 0.8)))
          const r = random()
          events.push({ kind: r < 0.4 ? 'loop' : r < 0.8 ? 'pause' : 'seam' })
        }
        events.push({ kind: random() < 0.5 ? 'song' : 'stop' })
        const result = run(state, events)
        expect(result.changes.length).toBeLessThanOrEqual(1)
        state = result.state
      }
    }
  })
})
