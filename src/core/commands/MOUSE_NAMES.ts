import type { MouseInput } from './MouseInput'

/** How the mouse inputs are written in the app. */
export const MOUSE_NAMES: Readonly<Record<MouseInput, string>> = {
  left: 'Left click',
  middle: 'Middle click',
  right: 'Right click',
  back: 'Mouse Back',
  forward: 'Mouse Forward',
  wheelUp: 'Wheel up',
  wheelDown: 'Wheel down',
  wheelLeft: 'Wheel tilt left',
  wheelRight: 'Wheel tilt right',
}
