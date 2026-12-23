import { describe, expect, it } from 'vitest'

import { EventBus } from '../events/EventBus'
import type { HandNote } from '../hands/HandNote'
import { FakeClock } from '../testing/FakeClock'
import { BarMap } from '../timing/BarMap'
import { TempoMap } from '../timing/TempoMap'
import { planQueue } from './planQueue'
import { Transport } from './Transport'
import type { TransportEvents } from './TransportEvents'

// 480 ppq, 120 BPM: a beat is 0.5 s, a bar 2 s. Sixteenths (120 ticks) are 0.125 s apart.
const PPQ = 480
const T0 = 50

const NOTES: HandNote[] = Array.from({ length: 64 }, (_, i) => ({
  id: `n${i}`,
  track: 0,
  midi: 60 + (i % 12),
  channel: 0,
  startTick: i * 120,
  endTick: i * 120 + 100,
  soundEndTick: i * 120 + 100,
  velocity: 90,
  hand: i % 2 === 0 ? 'right' : 'left',
}))

function playing() {
  const clock = new FakeClock(T0)
  const transport = new Transport({ clock, bus: new EventBus<TransportEvents>() })
  const endTick = 64 * 120
  transport.setSong({
    notes: NOTES,
    tempoMap: new TempoMap(PPQ, []),
    barMap: BarMap.fromSong({ ppq: PPQ, durationTicks: endTick, timeSignatureEvents: [] }, null),
    endTick,
  })
  transport.play()
  return { clock, transport }
}

const at = (times: readonly { readonly time: number }[]) =>
  times.map((t) => +(t.time - T0).toFixed(3))

describe('planQueue', () => {
  it('plans what starts in [from, to) at exact clock times, nothing dropped', () => {
    const { transport } = playing()
    const plan = planQueue(transport, { from: T0, to: T0 + 0.6, staleBefore: T0 - 0.05 }, 'off')
    expect(at(plan.notes)).toEqual([0, 0.125, 0.25, 0.375, 0.5])
    expect(plan.notes[1]).toMatchObject({
      midi: 61,
      hand: 'left',
      velocity: 90,
      deck: 0,
      preRoll: false,
    })
    expect(plan.notes[0]?.duration).toBeCloseTo(100 / 480 / 2, 9)
    expect(plan.dropped).toBe(0)
    expect(plan.clicks).toEqual([])
  })

  it('counts what falls before the stale line as dropped and plans the rest', () => {
    const { transport } = playing()
    const plan = planQueue(transport, { from: T0, to: T0 + 0.6, staleBefore: T0 + 0.3 }, 'off')
    expect(plan.dropped).toBe(3)
    expect(at(plan.notes)).toEqual([0.375, 0.5])
  })

  it('plans nothing, only drops, when the window is all stale', () => {
    const { transport } = playing()
    const plan = planQueue(transport, { from: T0, to: T0 + 0.2, staleBefore: T0 + 0.5 }, 'always')
    expect(plan).toEqual({ notes: [], clicks: [], dropped: 2 })
  })

  it('sees across a loop wrap: the loop start follows the loop end with no gap', () => {
    const { transport } = playing()
    transport.setLoop({ startBar: 1, endBar: 1 })
    const plan = planQueue(transport, { from: T0 + 1.8, to: T0 + 2.3, staleBefore: T0 }, 'off')
    expect(at(plan.notes)).toEqual([1.875, 2, 2.125, 2.25])
    expect(plan.notes.map((n) => n.midi)).toEqual([63, 60, 61, 62])
  })

  it('clicks on every beat in always mode, accenting downbeats, and none when off', () => {
    const { transport } = playing()
    const window = { from: T0, to: T0 + 2.1, staleBefore: T0 - 1 }
    expect(planQueue(transport, window, 'always').clicks).toEqual(
      [0, 0.5, 1, 1.5, 2].map((t, i) => ({ time: T0 + t, accent: i % 4 === 0 })),
    )
    expect(planQueue(transport, window, 'off').clicks).toEqual([])
    expect(planQueue(transport, window, 'preRoll').clicks).toEqual([])
  })

  it('is pure: the same window gives the same plan', () => {
    const { transport } = playing()
    const window = { from: T0 + 0.1, to: T0 + 0.7, staleBefore: T0 }
    expect(planQueue(transport, window, 'always')).toEqual(planQueue(transport, window, 'always'))
  })
})
