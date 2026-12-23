import { describe, expect, it } from 'vitest'

import { formFactorOf, panelsOver, targetMin } from './formFactorOf'

describe('formFactorOf', () => {
  it("gives Matt's phone its two layouts, with the browser's bars showing or not", () => {
    expect(formFactorOf(792, 360)).toBe('phone-landscape')
    expect(formFactorOf(915, 412)).toBe('phone-landscape')
    expect(formFactorOf(360, 780)).toBe('phone-portrait')
    expect(formFactorOf(412, 915)).toBe('phone-portrait')
  })

  it('keeps the tablet landscape and the desktop as they are, and the tablet upright apart', () => {
    expect(formFactorOf(1280, 800)).toBe('desktop')
    expect(formFactorOf(1024, 768)).toBe('desktop')
    expect(formFactorOf(1920, 1080)).toBe('desktop')
    expect(formFactorOf(800, 1280)).toBe('tablet-portrait')
    expect(formFactorOf(768, 1024)).toBe('tablet-portrait')
  })

  it('draws the lines at 500 high, 600 and 900 wide', () => {
    expect(formFactorOf(900, 499)).toBe('phone-landscape')
    expect(formFactorOf(900, 500)).toBe('desktop')
    expect(formFactorOf(599, 900)).toBe('phone-portrait')
    expect(formFactorOf(600, 900)).toBe('tablet-portrait')
    expect(formFactorOf(899, 1200)).toBe('tablet-portrait')
    expect(formFactorOf(900, 1200)).toBe('desktop')
  })

  it('treats a square viewport as upright', () => {
    expect(formFactorOf(500, 500)).toBe('phone-portrait')
    expect(formFactorOf(1000, 1000)).toBe('desktop')
  })
})

describe('formFactorOf across the phone range (round 6)', () => {
  it('lands every upright phone size, bars shown or hidden, below 360 wide too', () => {
    for (const [w, h] of [
      [360, 550],
      [360, 640],
      [375, 553],
      [390, 664],
      [412, 780],
      [430, 740],
      [430, 800],
      [430, 932],
      [320, 568],
    ] as const) {
      expect(formFactorOf(w, h), `${w} × ${h}`).toBe('phone-portrait')
    }
  })

  it('lands every sideways phone size, from 320 high', () => {
    for (const [w, h] of [
      [640, 320],
      [667, 320],
      [568, 320],
      [750, 340],
      [860, 360],
      [930, 430],
      [932, 430],
    ] as const) {
      expect(formFactorOf(w, h), `${w} × ${h}`).toBe('phone-landscape')
    }
  })

  it('keeps tablets where they were', () => {
    expect(formFactorOf(800, 1280)).toBe('tablet-portrait')
    expect(formFactorOf(1280, 800)).toBe('desktop')
    expect(formFactorOf(744, 1133)).toBe('tablet-portrait')
    expect(formFactorOf(1133, 744)).toBe('desktop')
  })
})

describe('targetMin and panelsOver', () => {
  it('asks 44 px on a phone, 48 on a tablet upright, nothing more on the desktop', () => {
    expect(targetMin('phone-landscape')).toBe(44)
    expect(targetMin('phone-portrait')).toBe(44)
    expect(targetMin('tablet-portrait')).toBe(48)
    expect(targetMin('desktop')).toBe(0)
  })

  it('opens panels over the player everywhere but the desktop', () => {
    expect(panelsOver('phone-landscape')).toBe(true)
    expect(panelsOver('phone-portrait')).toBe(true)
    expect(panelsOver('tablet-portrait')).toBe(true)
    expect(panelsOver('desktop')).toBe(false)
  })
})
