// @vitest-environment node
import { describe, expect, it } from 'vitest'

import { TaskProbe } from './TaskProbe'

/** A probe on a clock the test moves. */
function setUp(options: { heap?: number | null; limit?: number } = {}) {
  let t = 0
  const probe = new TaskProbe(
    () => t,
    () => options.heap ?? null,
    options.limit,
  )
  return { probe, advance: (ms: number) => (t += ms) }
}

describe('TaskProbe (milestone 15)', () => {
  it('off: runs the work, records nothing', () => {
    const { probe } = setUp()
    expect(probe.message('ticker', 'tick', () => 42)).toBe(42)
    expect(probe.span('x', () => 'y')).toBe('y')
    expect(probe.take().events).toEqual([])
  })

  it("on: a message's worker, type, time, size and the worker's own time", () => {
    const { probe, advance } = setUp()
    probe.enable(true)
    advance(100)
    probe.message('cages', 'cages', () => advance(30), { bytes: 640_000, workerMs: 2500 })
    expect(probe.take().events).toEqual([
      {
        kind: 'message',
        name: 'cages',
        type: 'cages',
        bytes: 640_000,
        workerMs: 2500,
        at: 100,
        ms: 30,
        depth: 0,
      },
    ])
  })

  it('spans inside a message are one deeper, and recorded before it (they end first)', () => {
    const { probe, advance } = setUp()
    probe.enable(true)
    probe.message('cages', 'cages', () => {
      advance(5)
      probe.span('cages: quads right', () => advance(20))
      probe.span('cages: quads left', () => advance(10))
    })
    const events = probe.take().events
    expect(events.map((e) => [e.name, e.depth, e.ms])).toEqual([
      ['cages: quads right', 1, 20],
      ['cages: quads left', 1, 10],
      ['cages', 0, 35],
    ])
  })

  it('a handler that throws is still timed, and its depth restored', () => {
    const { probe, advance } = setUp()
    probe.enable(true)
    expect(() =>
      probe.message('hands', 'detect', () => {
        advance(7)
        throw new Error('bad')
      }),
    ).toThrow('bad')
    probe.span('after', () => advance(1))
    expect(probe.take().events.map((e) => [e.name, e.depth, e.ms])).toEqual([
      ['hands', 0, 7],
      ['after', 0, 1],
    ])
  })

  it('the heap before and after, where the browser gives it', () => {
    const { probe } = setUp({ heap: 512.4 })
    probe.enable(true)
    probe.message('ticker', 'tick', () => {})
    probe.span('s', () => {})
    for (const e of probe.take().events) {
      expect(e).toMatchObject({ heapBeforeMB: 512.4, heapAfterMB: 512.4 })
    }
  })

  it('past the limit, events are counted, not kept; take() clears both', () => {
    const { probe } = setUp({ limit: 2 })
    probe.enable(true)
    for (let i = 0; i < 5; i++) probe.span(`s${i}`, () => {})
    const taken = probe.take()
    expect(taken.events).toHaveLength(2)
    expect(taken.overflow).toBe(3)
    expect(probe.take()).toEqual({ events: [], overflow: 0 })
  })
})
