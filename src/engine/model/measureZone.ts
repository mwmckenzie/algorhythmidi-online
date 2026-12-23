import type { ProtectedZone, ScreenPoint } from '@/core/zone/ProtectedZone'

import { KEYBOARD } from './KEYBOARD'

/**
 * The protected zone on screen (brief decision 131) from a projection of world points to CSS
 * pixels: the highway's ground (y = 0) across the keyboard's width, from the hit line (`nowZ`)
 * to `aheadLength` up it, and the box around the keyboard (from below the white keys to the
 * black keys' tops, from the hit line to the front edge at z = 0).
 */
export function measureZone(input: {
  readonly project: (x: number, y: number, z: number) => ScreenPoint
  readonly nowZ: number
  readonly aheadLength: number
  readonly keyTop: number
  readonly keyBottom: number
}): ProtectedZone {
  const { project, nowZ, aheadLength, keyTop, keyBottom } = input
  const farZ = nowZ - aheadLength
  const width = KEYBOARD.width
  const corners: ScreenPoint[] = []
  for (const x of [0, width])
    for (const y of [keyBottom, keyTop]) for (const z of [nowZ, 0]) corners.push(project(x, y, z))
  const xs = corners.map((p) => p.x)
  const ys = corners.map((p) => p.y)
  return {
    highway: [
      project(0, 0, nowZ),
      project(width, 0, nowZ),
      project(width, 0, farZ),
      project(0, 0, farZ),
    ],
    keyboard: {
      left: Math.min(...xs),
      top: Math.min(...ys),
      right: Math.max(...xs),
      bottom: Math.max(...ys),
    },
  }
}
