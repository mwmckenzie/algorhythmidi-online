// @vitest-environment node
import { describe, expect, it } from 'vitest'

import { mulberry32 } from '@/core/bench/mulberry32'

import { BUCKET, NoteSpans, type TickWindow } from './NoteSpans'

interface Span {
  readonly startTick: number
  readonly endTick: number
}

const span = (startTick: number, endTick: number): Span => ({ startTick, endTick })
const every = (n: number, step: number, length: number) =>
  Array.from({ length: n }, (_, i) => span(i * step, i * step + length))

/** Notes the window shows, by the plain rule. */
function shown(notes: readonly Span[], w: TickWindow): number[] {
  return notes.flatMap((n, i) =>
    n.endTick > w.from && n.startTick < w.to && n.startTick >= (w.startFrom ?? -Infinity)
      ? [i]
      : [],
  )
}

describe('NoteSpans', () => {
  it('covers every shown note of random songs, in both orders', () => {
    const rand = mulberry32(7)
    let missing = 0
    for (let song = 0; song < 60; song++) {
      const n = Math.floor(rand() * 200)
      const ascending = Array.from({ length: n }, () => {
        const start = Math.floor(rand() * 60) * 120
        // Some drones, some zero-length notes.
        return span(start, start + (rand() < 0.05 ? 4000 : Math.floor(rand() * 500)))
      }).sort((a, b) => a.startTick - b.startTick)
      for (const descending of [false, true]) {
        const notes = descending
          ? [...ascending].sort((a, b) => b.startTick - a.startTick)
          : ascending
        const spans = new NoteSpans(notes, descending)
        for (let k = 0; k < 40; k++) {
          const from = rand() * 9000 - 1000
          const w: TickWindow = {
            from,
            to: from + rand() * 2500,
            ...(rand() < 0.3 ? { startFrom: from - rand() * 1000 } : {}),
          }
          const { first, count } = spans.range(w)
          missing += shown(notes, w).filter((i) => i < first || i >= first + count).length
          expect(first).toBeGreaterThanOrEqual(0)
          expect(first + count).toBeLessThanOrEqual(n)
        }
      }
    }
    expect(missing).toBe(0)
  })

  it('reaches a whole bucket beyond the window on both sides, and starts on bucket edges', () => {
    const { first, count } = new NoteSpans(every(400, 10, 10), false).range({
      from: 1000,
      to: 2000,
    })
    expect(first % BUCKET).toBe(0)
    expect(100 - first).toBeGreaterThanOrEqual(BUCKET)
    expect(first + count - 200).toBeGreaterThanOrEqual(BUCKET)
    expect(count).toBeLessThan(100 + 4 * BUCKET)
  })

  it('says which windows have the same range', () => {
    const rand = mulberry32(3)
    const notes = every(300, 10, 35)
    const spans = new NoteSpans(notes, false)
    let compared = 0
    let wrong = 0
    for (let k = 0; k < 400; k++) {
      const from = rand() * 3400 - 200
      const w = { from, to: from + rand() * 600 }
      const b = spans.bounds(w)
      const inside = {
        from: Math.max(b.from, from - rand() * 10),
        to: Math.min(b.to, w.to + rand() * 10),
      }
      if (inside.from >= b.fromEnd || inside.to <= b.toStart) continue
      compared++
      if (JSON.stringify(spans.range(inside)) !== JSON.stringify(spans.range(w))) wrong++
    }
    expect(compared).toBeGreaterThan(300)
    expect(wrong).toBe(0)
  })

  it('keeps a drone that started long ago', () => {
    const spans = new NoteSpans([span(0, 100_000), ...every(400, 10, 10)], false)
    expect(spans.range({ from: 3000, to: 3500 }).first).toBe(0)
  })

  it('is empty before, after and without notes', () => {
    const spans = new NoteSpans(every(50, 10, 10), true)
    expect(spans.range({ from: -900, to: -100 }).count).toBe(0)
    expect(spans.range({ from: 9000, to: 9900 }).count).toBe(0)
    expect(new NoteSpans([], false).range({ from: 0, to: 100 }).count).toBe(0)
  })

  it('finds the largest range any playhead gives (milestone 11: buffers sized once)', () => {
    const rand = mulberry32(11)
    for (let song = 0; song < 40; song++) {
      const notes = Array.from({ length: 1 + Math.floor(rand() * 120) }, () => {
        const start = Math.floor(rand() * 4000)
        return span(start, start + 1 + Math.floor(rand() * 900))
      }).sort((a, b) => a.startTick - b.startTick)
      for (const descending of [false, true]) {
        const spans = new NoteSpans(descending ? [...notes].reverse() : notes, descending)
        const [before, after] = [Math.floor(rand() * 600), 200 + Math.floor(rand() * 2000)]
        // Brute force: whole ticks and the halves between them, across the song and beyond (with
        // whole-tick notes and margins the count is constant between whole ticks; the playhead
        // is anywhere between them while playing).
        let most = 0
        for (let tick = -3000; tick <= 7000; tick += 0.5) {
          most = Math.max(most, spans.range({ from: tick - before, to: tick + after }).count)
        }
        expect(spans.largestRange(before, after)).toBe(most)
      }
    }
  })

  it('finds the same ranges from packed ticks as from the notes (milestone 15: packed cages)', () => {
    const random = mulberry32(15)
    const notes = Array.from({ length: 300 }, (_, i) => {
      const startTick = i * 37 + Math.floor(random() * 30)
      return { startTick, endTick: startTick + 1 + Math.floor(random() * 2000) }
    }).sort((a, b) => a.startTick - b.startTick)
    // Four values an instance, as PackedCages keeps them: start, end, then two others.
    const ticks = new Float64Array(notes.flatMap((n) => [n.startTick, n.endTick, -1, -1]))
    for (const descending of [false, true]) {
      const listed = new NoteSpans(descending ? [...notes].reverse() : notes, descending)
      const packed = new NoteSpans(
        {
          ticks: descending
            ? new Float64Array(
                [...notes].reverse().flatMap((n) => [n.startTick, n.endTick, -1, -1]),
              )
            : ticks,
          stride: 4,
        },
        descending,
      )
      for (let from = -500; from < 12_000; from += 333) {
        const window = { from, to: from + 1500 }
        expect(packed.range(window)).toEqual(listed.range(window))
        expect(packed.bounds(window)).toEqual(listed.bounds(window))
      }
      expect(packed.largestRange(200, 1500)).toBe(listed.largestRange(200, 1500))
    }
  })
})
