import 'fake-indexeddb/auto'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it } from 'vitest'
import { nextTick } from 'vue'

import { GENERATOR_PRESETS } from '@/core/generate/GENERATOR_PRESETS'
import { DEFAULT_GENERATOR_SETTINGS } from '@/core/generate/readGeneratorSettings'

import { draftFileName, useGeneratorStore } from './generatorStore'

const wild = GENERATOR_PRESETS.find((p) => p.id === 'wild')!

describe('generatorStore', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
  })

  it('keeps settings, seed and switches over a reload', async () => {
    const store = useGeneratorStore()
    store.set('order', 5)
    store.setSeed('123')
    store.seedLocked = true
    store.playWhenReady = false
    await nextTick()
    setActivePinia(createPinia())
    const again = useGeneratorStore()
    expect(again.settings.order).toBe(5)
    expect([again.seed, again.seedLocked, again.playWhenReady]).toEqual([123, true, false])
  })

  it('starts from the defaults when what is stored makes no sense', () => {
    localStorage.setItem('algorhythmidi.generator', '{"settings":{"order":"x"},"seed":-4')
    const store = useGeneratorStore()
    expect(store.settings).toEqual(DEFAULT_GENERATOR_SETTINGS)
    expect(store.seed).toBeGreaterThan(0)
  })

  it('takes a style without touching length or lead, and can undo it', () => {
    const store = useGeneratorStore()
    expect(store.activePreset).toBe('classic')
    store.set('maxMinutes', 2)
    store.set('leadHand', 'left')
    const before = store.applyPreset(wild)
    expect(store.activePreset).toBe('wild')
    expect(store.settings).toMatchObject({ order: 1, maxMinutes: 2, leadHand: 'left' })
    store.set('order', 3)
    expect(store.activePreset).toBeNull()
    store.restore(before)
    expect(store.settings).toEqual(before)
  })

  it('ignores a seed that is no number', () => {
    const store = useGeneratorStore()
    store.setSeed('77')
    store.setSeed('abc')
    store.setSeed('0')
    expect(store.seed).toBe(77)
  })

  it('names files without characters a system refuses', () => {
    expect(draftFileName({ sourceTitle: 'Prelude: No. 1/2?', seed: 9 })).toBe(
      'Prelude No. 12 (generated 9).mid',
    )
  })
})
