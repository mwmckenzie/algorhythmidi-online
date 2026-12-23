import { expect, it } from 'vitest'

import { choiceFreedom } from './choiceFreedom'

it('is nothing when forced, full at a coin flip, and the entropy in between', () => {
  expect(choiceFreedom([])).toBe(0)
  expect(choiceFreedom([5])).toBe(0)
  expect(choiceFreedom([3, 3])).toBe(1)
  expect(choiceFreedom([99, 1])).toBeCloseTo(0.081, 3)
  expect(choiceFreedom([3, 1])).toBeCloseTo(0.811, 3)
})

it('is capped: more ways on, or a rare extra one, never lower it', () => {
  expect(choiceFreedom([1, 1, 1, 1])).toBe(1)
  expect(choiceFreedom([50, 49, 1])).toBe(1)
})

it('counts mutation, and takes weights that are all 0 as alike', () => {
  expect(choiceFreedom([99, 1], 1)).toBe(1)
  expect(choiceFreedom([99, 1], 0.3)).toBeGreaterThan(choiceFreedom([99, 1]))
  expect(choiceFreedom([0, 0])).toBe(1)
  expect(choiceFreedom([1, 0])).toBe(0)
})
