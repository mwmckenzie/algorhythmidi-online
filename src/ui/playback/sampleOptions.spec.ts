// @vitest-environment node
import { describe, expect, it } from 'vitest'

import { sampleOptions } from './sampleOptions'

const at = (hash: string, search = '') => sampleOptions({ hash, search })

describe('sampleOptions (milestone 14)', () => {
  it('by default, note starts are not counted', () => {
    expect(at('#/')).toEqual({ countStarts: false })
  })

  it("stats=1, in the hash route's query or the query before the hash", () => {
    expect(at('#/?stats=1')).toEqual({ countStarts: true })
    expect(at('#/', '?stats=1')).toEqual({ countStarts: true })
  })

  it('the listening flags are gone: they change nothing', () => {
    expect(at('#/?samples=first&firstpass=pp-mf6&softlpf=off')).toEqual({ countStarts: false })
  })
})
