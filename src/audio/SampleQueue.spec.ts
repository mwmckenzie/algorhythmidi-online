// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'

import { SampleQueue } from './SampleQueue'

/** A load per sample that finishes when the test says. */
function loads() {
  const pending = new Map<string, { resolve: (v: string) => void; reject: (e: Error) => void }>()
  const started: string[] = []
  const load = (sample: string) =>
    new Promise<string>((resolve, reject) => {
      started.push(sample)
      pending.set(sample, { resolve, reject })
    })
  const settle = () => new Promise<void>((r) => setTimeout(r, 0))
  const finish = async (sample: string) => {
    pending.get(sample)?.resolve(`buffer ${sample}`)
    pending.delete(sample)
    await settle()
  }
  const fail = async (sample: string) => {
    pending.get(sample)?.reject(new Error('404'))
    pending.delete(sample)
    await settle()
  }
  return { load, started, pending, finish, fail, settle }
}

describe('SampleQueue (milestone 14)', () => {
  it('never more than `limit` at once, the lowest rank first, read at each pick', async () => {
    const l = loads()
    const q = new SampleQueue(l.load)
    const rank = vi.fn<(s: string) => number>((s) => Number(s.slice(1)))
    const run = q.run(['s5', 's1', 's4', 's2', 's3'], () => 2, rank)
    expect(l.started).toEqual(['s1', 's2'])
    // A new song: high numbers first from the next pick on.
    rank.mockImplementation((s: string) => -Number(s.slice(1)))
    await l.finish('s1')
    expect(l.started).toEqual(['s1', 's2', 's5'])
    expect(l.pending.size).toBe(2)
    for (const s of ['s2', 's5', 's4', 's3']) await l.finish(s)
    const result = await run
    expect(l.started).toEqual(['s1', 's2', 's5', 's4', 's3'])
    expect([...result.loaded.keys()].sort()).toEqual(['s1', 's2', 's3', 's4', 's5'])
    expect(result.failed).toEqual([])
  })

  it('the limit is read as each slot frees: lowered, the loads in flight finish; raised, poke starts more', async () => {
    const l = loads()
    const q = new SampleQueue(l.load)
    let limit = 4
    const run = q.run(
      ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'],
      () => limit,
      () => 0,
    )
    expect(l.started).toHaveLength(4)
    // Play pressed: down to 1. The four in flight finish; one at a time after.
    limit = 1
    await l.finish('a')
    await l.finish('b')
    await l.finish('c')
    expect(l.started).toHaveLength(4)
    await l.finish('d')
    expect(l.started).toHaveLength(5)
    expect(l.pending.size).toBe(1)
    // Stopped again: up to 3, at once.
    limit = 3
    q.poke()
    expect(l.pending.size).toBe(3)
    for (const s of ['e', 'f', 'g', 'h']) await l.finish(s)
    expect((await run).loaded.size).toBe(8)
  })

  it('a failed sample is tried once more, then reported', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    const l = loads()
    const run = new SampleQueue(l.load).run(
      ['a', 'b'],
      () => 1,
      () => 0,
    )
    await l.fail('a')
    await l.finish('b')
    expect(l.started).toEqual(['a', 'b', 'a'])
    await l.fail('a')
    const result = await run
    expect(result.failed).toEqual(['a'])
    expect([...result.loaded.keys()]).toEqual(['b'])
    expect(error).toHaveBeenCalledOnce()
    error.mockRestore()
  })

  it('stop: nothing new starts, and what finishes after is dropped', async () => {
    const l = loads()
    const q = new SampleQueue(l.load)
    const run = q.run(
      ['a', 'b', 'c'],
      () => 1,
      () => 0,
    )
    q.stop()
    await l.finish('a')
    const result = await run
    expect(l.started).toEqual(['a'])
    expect(result.loaded.size).toBe(0)
  })
})
