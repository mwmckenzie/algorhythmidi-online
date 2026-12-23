import { expect, it } from 'vitest'

import { matchToSource } from './matchToSource'

const match = (made: string, source: string, passage = 4) =>
  matchToSource([...made], [...source], passage)

it('is the share of the steps in passages of the source', () => {
  expect(match('abcdefgh', 'abcdefgh')).toBe(1)
  expect(match('abcdxxxx', 'abcdefgh')).toBe(0.5)
  expect(match('xxabcdex', 'abcdefgh')).toBe(5 / 8)
  expect(match('', 'abc')).toBe(0)
})

it('leaves out runs shorter than a passage', () => {
  expect(match('abcfghabc', 'abcdefgh')).toBe(0)
})

it('joins passages back to back, and counts overlapping ones once', () => {
  expect(match('efghabcd', 'abcdefgh')).toBe(1)
  // abcd and cdab both are in the source, sharing cd.
  expect(match('abcdab', 'abcdxcdab')).toBe(1)
})

it('finds a passage wherever the source has it', () => {
  expect(match('abab', 'abxabab')).toBe(1)
})
